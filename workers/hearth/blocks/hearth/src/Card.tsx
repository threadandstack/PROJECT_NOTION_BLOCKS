import type { NotionPagePropertyWrite } from "@notionhq/custom-blocks/pages"
import type { ReactNode } from "react"
import { useState } from "react"
import type { Book, Deal, Doc, Meeting, Person, Task, Touch } from "./crm"
import {
  agoText,
  aroundNow,
  companyOfDeal,
  companyOfPerson,
  dayText,
  dealName,
  dealsOf,
  docName,
  docsOfDeal,
  docsOfPerson,
  dueText,
  gmailDraft,
  gmailThreads,
  isOpenStage,
  isOutward,
  meetingName,
  meetingsOfDeal,
  meetingsOfPerson,
  money,
  peopleOf,
  personName,
  stageLabel,
  STAGES,
  taskName,
  tasksOfDeal,
  tasksOfPerson,
  timeText,
  touchLink,
  touchesOfDeal,
  touchesOfPerson,
  whenText,
  WON_STAGE,
} from "./crm"
import { Choice, Field } from "./Field"
import type { IconName } from "./icons"
import { BackIcon, channelIcon, Icon, PlusIcon } from "./icons"
import type { Row, WriteResult } from "./rows"

/**
 * One person, or one deal, opened. The wide column is the work around it:
 * what is to do, the meetings, the documents and what has been said, each a
 * short list. The narrow column is the few facts worth changing, changed
 * where they are read. Every row opens the thing it names in Notion.
 */

const SHOWN = 4

/** A list that shows its first few rows, and the rest when asked. */
function Few<T>({ items, children }: { items: readonly T[]; children: (item: T) => ReactNode }) {
  const [every, setEvery] = useState(false)
  const shown = every ? items : items.slice(0, SHOWN)
  return (
    <>
      <ul className="said">{shown.map(children)}</ul>
      {items.length > SHOWN && (
        <button type="button" className="view-more" aria-expanded={every} onClick={() => setEvery(!every)}>
          {every ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  )
}

function Section({ icon, label, count, children }: { icon: IconName; label: string; count?: number; children: ReactNode }) {
  return (
    <section aria-label={label}>
      <h2 className="board-heading">
        <Icon name={icon} /> {label}
        {count !== undefined && count > 0 && <span className="board-count">{count}</span>}
      </h2>
      {children}
    </section>
  )
}

/** One line of a list: a mark, a name with a quieter line under it, and when. Pressing it opens what it names. */
function Line({ icon, title, note, when, whenTitle, label, onOpen }: { icon: IconName; title: string; note?: string; when?: string; whenTitle?: string; label?: string; onOpen?: () => void }) {
  const body = (
    <>
      <span className="said-mark">
        <Icon name={icon} size={14} />
      </span>
      <span className="said-words">
        <span className="said-title">{title}</span>
        {note && <span className="said-summary">{note}</span>}
      </span>
      {when && (
        <span className="said-when" title={whenTitle}>
          {when}
        </span>
      )}
    </>
  )
  return onOpen ? (
    <button type="button" className="said-row is-link" onClick={onOpen} aria-label={label}>
      {body}
    </button>
  ) : (
    <div className="said-row">{body}</div>
  )
}

/** What has been said, newest first. */
function Said({ touches, now, onLink }: { touches: readonly Touch[]; now: Date; onLink: (url: string) => void }) {
  return (
    <Few items={touches}>
      {(touch) => {
        const link = touchLink(touch)
        const title = touch.title || "No subject"
        return (
          <li key={touch.id}>
            <Line
              icon={channelIcon(touch.channel)}
              title={title}
              note={touch.summary}
              when={[isOutward(touch) ? "Sent" : "", agoText(touch.at, now)].filter(Boolean).join(" ")}
              whenTitle={dayText(touch.at, now)}
              label={`${title}. Opens the thread.`}
              onOpen={link ? () => onLink(link) : undefined}
            />
          </li>
        )
      }}
    </Few>
  )
}

/** Meetings: what is in the diary first, soonest at the head, then what has been held. */
function Meetings({ meetings, now, onOpen }: { meetings: readonly Meeting<Row>[]; now: Date; onOpen: (row: Row) => void }) {
  const { ahead, past } = aroundNow(meetings, now)
  const coming = new Set(ahead.map((meeting) => meeting.id))
  return (
    <Few items={[...ahead, ...past]}>
      {(meeting) => {
        const soon = coming.has(meeting.id)
        return (
          <li key={meeting.id} className={soon ? "is-ahead" : undefined}>
            <Line
              icon="calendar"
              title={meetingName(meeting)}
              when={soon ? [whenText(meeting.at, now), timeText(meeting.at)].filter(Boolean).join(", ") : agoText(meeting.at, now)}
              whenTitle={dayText(meeting.at, now)}
              label={`${meetingName(meeting)}. Opens the meeting.`}
              onOpen={() => onOpen(meeting.row)}
            />
          </li>
        )
      }}
    </Few>
  )
}

function Documents({ docs, now, onOpen }: { docs: readonly Doc<Row>[]; now: Date; onOpen: (row: Row) => void }) {
  return (
    <Few items={docs}>
      {(doc) => (
        <li key={doc.id}>
          <Line icon="doc" title={docName(doc)} note={[doc.kind, doc.status].filter(Boolean).join(" · ")} when={dayText(doc.at, now)} label={`${docName(doc)}. Opens the document.`} onOpen={() => onOpen(doc.row)} />
        </li>
      )}
    </Few>
  )
}

/**
 * What is to do: a circle to tick, the task, and when it is due. A ticked task
 * moves at once to the folded list of what is done; Notion is told, and the
 * tick comes back off if Notion says no.
 */
function Tasks({
  tasks,
  now,
  onTick,
  onOpen,
  onAdd,
}: {
  tasks: readonly Task<Row>[]
  now: Date
  onTick: (task: Task<Row>, done: boolean) => Promise<boolean>
  onOpen: (row: Row) => void
  /** Left out where a task can't be tied to what is open. */
  onAdd?: (name: string) => Promise<boolean>
}) {
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  const [folded, setFolded] = useState(true)
  const [name, setName] = useState("")
  const [adding, setAdding] = useState(false)
  const [failed, setFailed] = useState(false)
  const isDone = (task: Task<Row>) => ticked[task.id] ?? task.done
  const open = tasks.filter((task) => !isDone(task))
  const over = tasks.filter(isDone)

  const tick = async (task: Task<Row>) => {
    const next = !isDone(task)
    setTicked((current) => ({ ...current, [task.id]: next }))
    if (await onTick(task, next)) return
    setTicked((current) => {
      const { [task.id]: _undone, ...rest } = current
      return rest
    })
  }
  const add = async () => {
    const wanted = name.trim()
    if (!wanted || adding || !onAdd) return
    setAdding(true)
    const made = await onAdd(wanted)
    setAdding(false)
    setFailed(!made)
    if (made) setName("")
  }
  const row = (task: Task<Row>) => {
    const done = isDone(task)
    const due = dueText({ due: task.due, done }, now)
    return (
      <li key={task.id}>
        <div className={done ? "said-row task-row is-done" : "said-row task-row"}>
          <button type="button" className={done ? "task-tick is-done" : "task-tick"} role="checkbox" aria-checked={done} aria-label={`${taskName(task)}: done`} onClick={() => void tick(task)}>
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path d="M3.5 8.5 6.5 11.5 12.5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button type="button" className="task-name" onClick={() => onOpen(task.row)} aria-label={`${taskName(task)}. Opens the task.`}>
            {taskName(task)}
          </button>
          {due.text && (
            <span className={due.late ? "said-when is-late" : "said-when"} title={dayText(task.due, now)}>
              {due.late && <span className="pipeline-due" aria-hidden="true" />}
              {due.text}
            </span>
          )}
        </div>
      </li>
    )
  }

  return (
    <>
      {open.length > 0 && <ul className="said">{open.map(row)}</ul>}
      {open.length === 0 && !onAdd && over.length === 0 && <p className="board-empty">Nothing to do.</p>}
      {onAdd && (
        <form
          className="task-add"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <PlusIcon />
          <input
            className="task-add-input"
            value={name}
            disabled={adding}
            placeholder="Add a task"
            aria-label="Add a task"
            onChange={(event) => {
              setName(event.target.value)
              setFailed(false)
            }}
          />
        </form>
      )}
      {failed && (
        <p className="board-empty is-wrong" role="alert">
          Not added. Press Enter to try again.
        </p>
      )}
      {over.length > 0 && (
        <>
          <button type="button" className="view-more" aria-expanded={!folded} onClick={() => setFolded(!folded)}>
            {folded ? `${over.length} done` : "Hide done"}
          </button>
          {!folded && <ul className="said">{over.map(row)}</ul>}
        </>
      )}
    </>
  )
}

/** One sentence for the lists that have nothing in them, in place of a heading and an empty line each. */
function None({ kinds }: { kinds: readonly string[] }) {
  if (kinds.length === 0) return null
  const listed = kinds.length === 1 ? kinds[0] : `${kinds.slice(0, -1).join(", ")} or ${kinds[kinds.length - 1]}`
  return <p className="board-empty card-none">No {listed} yet.</p>
}

/**
 * Where a deal stands, as the road it travels: every open stage in order,
 * the one it is at lit, the ones behind it filled. Press a stage to move the
 * deal there. The ways a deal ends sit apart, at the far end.
 */
function Path({ stages, value, onPick }: { stages: readonly { name: string; label: string }[]; value: string; onPick: (stage: string) => void }) {
  const known = new Set<string>(STAGES.map((stage) => stage.name))
  const road = [...stages.filter((stage) => !known.has(stage.name)), ...stages.filter((stage) => known.has(stage.name) && (isOpenStage(stage.name) || stage.name === WON_STAGE))]
  const ends = stages.filter((stage) => !road.includes(stage))
  const at = road.findIndex((stage) => stage.name === value)
  return (
    <div className="path" role="group" aria-label="Stage">
      <ol className="path-steps">
        {road.map((stage, place) => (
          <li key={stage.name}>
            <button
              type="button"
              className={place === at ? "path-step is-here" : at >= 0 && place < at ? "path-step is-past" : "path-step"}
              aria-current={place === at ? "step" : undefined}
              aria-label={place === at ? `${stage.label}, where the deal stands` : `Move to ${stage.label}`}
              onClick={() => place !== at && onPick(stage.name)}
            >
              {stage.label}
            </button>
          </li>
        ))}
      </ol>
      {ends.length > 0 && (
        <select className={at < 0 && value ? "narrow path-ends is-here" : "narrow path-ends"} aria-label="Close the deal" value={at < 0 ? value : ""} onChange={(event) => event.target.value && onPick(event.target.value)}>
          <option value="">Close as…</option>
          {ends.map((stage) => (
            <option key={stage.name} value={stage.name}>
              {stage.label}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

function Frame({
  title,
  onTitle,
  sub,
  backLabel,
  onBack,
  actions,
  path,
  main,
  aside,
}: {
  title: string
  onTitle: (next: string) => Promise<WriteResult>
  sub: string
  backLabel: string
  onBack: () => void
  actions: ReactNode
  path?: ReactNode
  main: ReactNode
  aside: ReactNode
}) {
  const [draft, setDraft] = useState(title)
  const [wrong, setWrong] = useState(false)
  const save = async () => {
    const next = draft.trim()
    if (!next || next === title) return setDraft(next || title)
    const saved = await onTitle(next).catch(() => ({ status: "error" as const, error: { message: "" } }))
    setWrong(saved.status === "error")
  }
  return (
    <div className="view card">
      <button type="button" className="chip published-back" onClick={onBack}>
        <BackIcon /> {backLabel}
      </button>
      <header className="card-head">
        <input
          className="view-title card-title"
          value={draft}
          aria-label="Name"
          onChange={(event) => {
            setDraft(event.target.value)
            setWrong(false)
          }}
          onBlur={() => void save()}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return
            event.preventDefault()
            event.currentTarget.blur()
          }}
        />
        {wrong && (
          <p className="board-empty is-wrong" role="alert">
            The name wasn't saved. Press Enter to try again.
          </p>
        )}
        {sub && <p className="home-moved">{sub}</p>}
        <div className="card-actions">{actions}</div>
      </header>
      {path}
      <div className="card-columns">
        <div className="card-main">{main}</div>
        <aside className="card-aside">{aside}</aside>
      </div>
    </div>
  )
}

const words = (plain: string) => ({ type: "rich_text" as const, richText: plain ? [{ plainText: plain }] : [] })
const title = (plain: string) => ({ type: "title" as const, title: [{ plainText: plain }] })

export function PersonCard({
  book,
  person,
  now,
  lifecycles,
  statusWrite,
  backLabel,
  onBack,
  onDeal,
  onNewDeal,
  onTick,
  onLink,
  onNotion,
}: {
  book: Book<Row, Row>
  person: Person<Row>
  now: Date
  lifecycles: readonly string[]
  statusWrite: (name: string) => NotionPagePropertyWrite
  backLabel: string
  onBack: () => void
  onDeal: (deal: Deal<Row>) => void
  /** Start a deal with this person on it. */
  onNewDeal: (person: Person<Row>) => void
  onTick: (task: Task<Row>, done: boolean) => Promise<boolean>
  onLink: (url: string) => void
  onNotion: (row: Row) => void
}) {
  const touches = touchesOfPerson(book, person)
  const deals = dealsOf(book, person)
  const tasks = tasksOfPerson(book, person)
  const meetings = meetingsOfPerson(book, person)
  const docs = docsOfPerson(book, person)
  const set = (properties: Parameters<Row["update"]>[0]["properties"]) => person.row.update({ properties })
  return (
    <Frame
      title={person.name}
      onTitle={(next) => set({ title: title(next) })}
      sub={[person.job, companyOfPerson(book, person)].filter(Boolean).join(" · ")}
      backLabel={backLabel}
      onBack={onBack}
      actions={
        <>
          {person.email && (
            <button type="button" className="chip is-main" onClick={() => onLink(gmailDraft(person.email))}>
              <Icon name="mail" size={14} /> Write an email
            </button>
          )}
          {person.email && (
            <button type="button" className="chip" onClick={() => onLink(gmailThreads(person.email))}>
              <Icon name="search" size={14} /> Find in Gmail
            </button>
          )}
          {person.linkedin && (
            <button type="button" className="chip" onClick={() => onLink(person.linkedin)}>
              <Icon name="link" size={14} /> LinkedIn
            </button>
          )}
          <button type="button" className="chip" onClick={() => onNotion(person.row)}>
            <Icon name="note" size={14} /> Open in Notion
          </button>
        </>
      }
      main={
        <>
          <Section icon="board" label="Deals" count={deals.length}>
            {deals.length === 0 ? (
              <p className="board-empty">
                None yet.
                <button type="button" className="empty-step" onClick={() => onNewDeal(person)}>
                  Start one
                </button>
              </p>
            ) : (
              <Few items={deals}>
                {(deal) => (
                  <li key={deal.id}>
                    <Line icon="board" title={dealName(deal)} when={[stageLabel(deal.stage), money(deal.value)].filter(Boolean).join(" · ")} label={`${dealName(deal)}. Opens the deal.`} onOpen={() => onDeal(deal)} />
                  </li>
                )}
              </Few>
            )}
          </Section>
          {tasks.length > 0 && (
            <Section icon="tasks" label="Tasks" count={tasks.filter((task) => !task.done).length}>
              <Tasks tasks={tasks} now={now} onTick={onTick} onOpen={onNotion} />
            </Section>
          )}
          {meetings.length > 0 && (
            <Section icon="calendar" label="Meetings" count={meetings.length}>
              <Meetings meetings={meetings} now={now} onOpen={onNotion} />
            </Section>
          )}
          {docs.length > 0 && (
            <Section icon="doc" label="Documents" count={docs.length}>
              <Documents docs={docs} now={now} onOpen={onNotion} />
            </Section>
          )}
          {touches.length > 0 && (
            <Section icon="mail" label="Said" count={touches.length}>
              <Said touches={touches} now={now} onLink={onLink} />
            </Section>
          )}
          <None kinds={[tasks.length === 0 ? "tasks" : "", meetings.length === 0 ? "meetings" : "", docs.length === 0 ? "documents" : "", touches.length === 0 ? "messages" : ""].filter(Boolean)} />
        </>
      }
      aside={
        <section className="panel card-facts" aria-label="Details">
          <Field icon="mail" label="Email" kind="email" value={person.email} placeholder="Add an address" onSave={(next) => set({ email: { type: "email", email: next || null } })} />
          <Field icon="phone" label="Phone" kind="tel" value={person.phone} placeholder="Add a number" onSave={(next) => set({ phone: { type: "phone_number", phoneNumber: next || null } })} />
          <Field icon="role" label="Role" value={person.job} placeholder="What they do" onSave={(next) => set({ job: words(next) })} />
          <Choice icon="clock" label="Lifecycle" value={person.lifecycle} options={lifecycles.map((name) => ({ name, label: name }))} onSave={(next) => void set({ lifecycle: statusWrite(next) })} />
          <Field icon="note" label="About" long value={person.bio} placeholder="A few words about them" onSave={(next) => set({ bio: words(next) })} />
        </section>
      }
    />
  )
}

export function DealCard({
  book,
  deal,
  now,
  stages,
  backLabel,
  onBack,
  onStage,
  onPerson,
  onTick,
  onAddTask,
  onLink,
  onNotion,
}: {
  book: Book<Row, Row>
  deal: Deal<Row>
  now: Date
  stages: readonly { name: string; label: string }[]
  backLabel: string
  onBack: () => void
  onStage: (deal: Deal<Row>, stage: string) => void
  onPerson: (person: Person<Row>) => void
  onTick: (task: Task<Row>, done: boolean) => Promise<boolean>
  /** Add a task tied to this deal. */
  onAddTask: (name: string, deal: Deal<Row>) => Promise<boolean>
  onLink: (url: string) => void
  onNotion: (row: Row) => void
}) {
  const people = peopleOf(book, deal)
  const touches = touchesOfDeal(book, deal)
  const tasks = tasksOfDeal(book, deal)
  const meetings = meetingsOfDeal(book, deal)
  const docs = docsOfDeal(book, deal)
  const first = people.find((person) => person.email)
  const set = (properties: Parameters<Row["update"]>[0]["properties"]) => deal.row.update({ properties })
  const amount = (next: string): number | null => {
    const figure = Number(next.replace(/[£,\s]/g, ""))
    return next && Number.isFinite(figure) ? figure : null
  }
  return (
    <Frame
      title={deal.name}
      onTitle={(next) => set({ title: title(next) })}
      sub={companyOfDeal(book, deal)}
      backLabel={backLabel}
      onBack={onBack}
      actions={
        <>
          {first && (
            <button type="button" className="chip is-main" onClick={() => onLink(gmailDraft(first.email))}>
              <Icon name="mail" size={14} /> Write to {personName(first).split(" ")[0]}
            </button>
          )}
          <button type="button" className="chip" onClick={() => onNotion(deal.row)}>
            <Icon name="note" size={14} /> Open in Notion
          </button>
        </>
      }
      path={<Path stages={stages} value={deal.stage} onPick={(next) => onStage(deal, next)} />}
      main={
        <>
          <Section icon="tasks" label="Tasks" count={tasks.filter((task) => !task.done).length}>
            <Tasks tasks={tasks} now={now} onTick={onTick} onOpen={onNotion} onAdd={(name) => onAddTask(name, deal)} />
          </Section>
          {meetings.length > 0 && (
            <Section icon="calendar" label="Meetings" count={meetings.length}>
              <Meetings meetings={meetings} now={now} onOpen={onNotion} />
            </Section>
          )}
          {docs.length > 0 && (
            <Section icon="doc" label="Documents" count={docs.length}>
              <Documents docs={docs} now={now} onOpen={onNotion} />
            </Section>
          )}
          {touches.length > 0 && (
            <Section icon="mail" label="Said" count={touches.length}>
              <Said touches={touches} now={now} onLink={onLink} />
            </Section>
          )}
          <None kinds={[meetings.length === 0 ? "meetings" : "", docs.length === 0 ? "documents" : "", touches.length === 0 ? "messages" : ""].filter(Boolean)} />
        </>
      }
      aside={
        <>
          <section className="panel card-facts" aria-label="Details">
            <Field icon="worth" label="Worth" kind="text" value={deal.value === undefined ? "" : String(deal.value)} placeholder="£" onSave={(next) => set({ value: { type: "number", number: amount(next) } })} />
            <Field
              icon="clock"
              label="Chance, %"
              kind="number"
              value={deal.chance === undefined ? "" : String(Math.round(deal.chance * 100))}
              placeholder="How warm it is"
              onSave={(next) => set({ chance: { type: "number", number: amount(next) === null ? null : Math.max(0, Math.min(100, amount(next)!)) / 100 } })}
            />
            <Field icon="calendar" label="Close by" kind="date" value={deal.closeBy.slice(0, 10)} placeholder="A date" onSave={(next) => set({ closeBy: { type: "date", date: next ? { start: next } : null } })} />
            <Field icon="note" label="Notes" long value={deal.notes} placeholder="A line or two to yourself" onSave={(next) => set({ notes: words(next) })} />
          </section>
          <Section icon="people" label="People" count={people.length}>
            {people.length === 0 ? (
              <p className="board-empty">Nobody is linked yet. Link someone in Notion.</p>
            ) : (
              <Few items={people}>
                {(person) => (
                  <li key={person.id}>
                    <Line icon="person" title={personName(person)} note={person.job} label={`${personName(person)}. Opens the person.`} onOpen={() => onPerson(person)} />
                  </li>
                )}
              </Few>
            )}
          </Section>
        </>
      }
    />
  )
}
