import { useState } from "react"
import type { Book, Column, Deal } from "./crm"
import { QUIET_DAYS } from "./config"
import { agoText, byUrgency, companyOfDeal, dealName, lastTouch, money, needsYou, nextMeeting, stageMoves, tasksOfDeal, whenText } from "./crm"
import { Icon, PlusIcon } from "./icons"
import { pickable } from "./Picker"
import type { Row } from "./rows"
import { SILENT } from "./states"

/**
 * The pipeline as a board: a column for each stage a deal can be in, resting
 * straight on the photograph. Drag a card to another column to move the deal;
 * the same move is a small button on each card, for a keyboard or a finger.
 */

/** The rows chosen at this moment, read from the page: the Picker paints them. */
const pickedIds = (): string[] => [...document.querySelectorAll<HTMLElement>("[data-pick][data-picked]")].flatMap((node) => (node.dataset.pick ? [node.dataset.pick] : []))

export function Pipeline({
  book,
  asking = false,
  columns,
  closed,
  now,
  quiet,
  onClosed,
  onOpen,
  onMove,
  onAdd,
}: {
  book: Book<Row, Row>
  /** True when the page was asked for a new deal: the first column opens for its name. */
  asking?: boolean
  columns: readonly Column<Row>[]
  /** True while the deals that are over are showing, not the ones in play. */
  closed: boolean
  now: Date
  quiet: string | null
  onClosed: (closed: boolean) => void
  onOpen: (deal: Deal<Row>) => void
  /** Put deals in another stage. */
  onMove: (deals: readonly Deal<Row>[], stage: string) => void
  /** Make a deal from a name, in a stage. Resolves true once Notion has taken it. */
  onAdd: (name: string, stage: string) => Promise<boolean>
}) {
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  // The column a new deal is being named in, and what has been typed.
  const [naming, setNaming] = useState<string | null>(asking && !closed ? (columns[0]?.stage ?? null) : null)
  const [name, setName] = useState("")
  const [adding, setAdding] = useState(false)
  const [failed, setFailed] = useState(false)
  const everyDeal = columns.flatMap((column) => column.deals)
  // What is waiting on you, so each column reads from the top as what to do next. Deals that are over wait on nobody.
  const waiting = closed ? [] : needsYou(book, now, QUIET_DAYS)
  const whyOf = new Map(waiting.map((one) => [one.deal.id, one.why]))

  const dropOn = (stage: string, id: string | null) => {
    setDragging(null)
    setOver(null)
    if (!id) return
    const chosen = pickedIds()
    const ids = chosen.includes(id) ? chosen : [id]
    const moving = everyDeal.filter((deal) => ids.includes(deal.row.id) && deal.stage !== stage)
    if (moving.length > 0) onMove(moving, stage)
  }
  const add = async (stage: string) => {
    const wanted = name.trim()
    if (!wanted || adding) return
    setAdding(true)
    setFailed(false)
    const made = await onAdd(wanted, stage).catch(() => false)
    setAdding(false)
    setFailed(!made)
    if (!made) return
    setName("")
    setNaming(null)
  }

  return (
    <div className="view">
      <header className="view-head">
        <h1 className="view-title">Pipeline</h1>
        <div className="ways" role="tablist" aria-label="Which deals">
          <button type="button" role="tab" aria-selected={!closed} className={closed ? "way" : "way is-on"} onClick={() => onClosed(false)}>
            <Icon name="board" size={14} /> In play
          </button>
          <button type="button" role="tab" aria-selected={closed} className={closed ? "way is-on" : "way"} onClick={() => onClosed(true)}>
            <Icon name="done" size={14} /> Over
          </button>
        </div>
      </header>
      <div className="board pipeline">
        {columns.map((column, place) => (
          <section
            key={column.stage}
            className={["board-column", over === column.stage ? "is-target" : "", column.deals.length === 0 && naming !== column.stage ? "is-empty" : ""].filter(Boolean).join(" ")}
            aria-label={column.label}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = "move"
              if (over !== column.stage) setOver(column.stage)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver((current) => (current === column.stage ? null : current))
            }}
            onDrop={(event) => {
              event.preventDefault()
              dropOn(column.stage, dragging ?? event.dataTransfer.getData("text/plain"))
            }}
          >
            <h2 className="board-heading">
              <span className="pipeline-stage">{column.label}</span>
              {column.deals.length > 0 && <span className="board-count">{column.deals.length}</span>}
              {column.worth > 0 && <span className="pipeline-worth">{money(column.worth)}</span>}
              <button
                type="button"
                className="home-more pipeline-add"
                aria-label={`Add a deal to ${column.label}`}
                title="Add a deal here"
                onClick={() => {
                  setNaming(naming === column.stage ? null : column.stage)
                  setName("")
                  setFailed(false)
                }}
              >
                <PlusIcon />
              </button>
            </h2>
            {naming === column.stage && (
              <div className="scratch-add pipeline-new">
                <input
                  className="scratch-input"
                  autoFocus
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    setFailed(false)
                  }}
                  placeholder="Name the deal"
                  aria-label="A new deal's name"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") return setNaming(null)
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return
                    event.preventDefault()
                    void add(column.stage)
                  }}
                  readOnly={adding}
                />
              </div>
            )}
            {naming === column.stage && failed && (
              <p className="board-empty is-wrong" role="alert">
                Not added, and still in the field. Press Enter to try again.
              </p>
            )}
            {column.deals.length === 0 ? (
              <p className="board-empty">{quiet === null ? "" : place === 0 ? quiet : SILENT}</p>
            ) : (
              <ul className="board-cards">
                {byUrgency(book, column.deals, waiting, now).map((deal) => {
                  const company = companyOfDeal(book, deal)
                  const why = whyOf.get(deal.id) ?? ""
                  const due = why.startsWith("Due ")
                  // One muted line: why it waits, said shortly, or when it was last touched.
                  const touched = due ? why : why === "Nothing logged yet" ? "Nothing logged" : agoText(lastTouch(book, deal, now), now)
                  // A meeting in the diary says more than when the deal was last touched, and takes that line's place.
                  const next = closed ? undefined : nextMeeting(book, deal, now)
                  const todo = closed ? 0 : tasksOfDeal(book, deal).filter((task) => !task.done).length
                  return (
                    <li
                      key={deal.id}
                      className={dragging === deal.row.id ? "board-item is-dragging" : "board-item is-loose"}
                      {...pickable({ id: deal.row.id, remove: () => deal.row.remove(), restore: () => deal.row.restore(), open: async () => onOpen(deal) }, "deal")}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move"
                        event.dataTransfer.setData("text/plain", deal.row.id)
                        setDragging(deal.row.id)
                      }}
                      onDragEnd={() => {
                        setDragging(null)
                        setOver(null)
                      }}
                    >
                      <button type="button" className="board-card" onClick={() => onOpen(deal)}>
                        <span className="board-card-title">{dealName(deal)}</span>
                        {company && <span className="board-card-words">{company}</span>}
                        <span className="board-card-meta">
                          {money(deal.value) && <span className="board-card-note pipeline-value">{money(deal.value)}</span>}
                          {next && !due ? (
                            <span className="board-card-note pipeline-mark" title="The next meeting">
                              <Icon name="calendar" size={13} /> {whenText(next.at, now)}
                            </span>
                          ) : (
                            touched && (
                              <span className="board-card-note">
                                {due && <span className="pipeline-due" aria-hidden="true" />}
                                {touched}
                              </span>
                            )
                          )}
                          {todo > 0 && (
                            <span className="board-card-note pipeline-mark" title={todo === 1 ? "One task to do" : `${todo} tasks to do`}>
                              <Icon name="tasks" size={13} /> {todo}
                            </span>
                          )}
                        </span>
                      </button>
                      {stageMoves(deal.stage).length > 0 && (
                        <div className="story-moves board-moves">
                          {stageMoves(deal.stage).map((move) => (
                            <button key={move.stage} type="button" className="story-move" onClick={() => onMove([deal], move.stage)} aria-label={`Move “${dealName(deal)}” ${move.label.toLowerCase()}`}>
                              {move.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
