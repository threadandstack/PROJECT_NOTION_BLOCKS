import type { NotionPagePropertyWrite } from "@notionhq/custom-blocks/pages"
import type { ReactNode } from "react"
import { useState } from "react"
import type { Book, Deal, Person, Touch } from "./crm"
import { agoText, companyOfDeal, companyOfPerson, dayText, dealName, dealsOf, gmailDraft, gmailThreads, isOutward, money, peopleOf, personName, stageLabel, touchLink, touchesOfDeal, touchesOfPerson } from "./crm"
import { Choice, Field } from "./Field"
import { BackIcon, channelIcon, Icon } from "./icons"
import type { Row, WriteResult } from "./rows"

/**
 * One person, or one deal, opened: the few facts worth changing on the left,
 * and what has been said on the right. Everything on the left is changed
 * where it is read. The rest of the row is one press away in Notion.
 */

const TOUCHES_SHOWN = 5

/** What has been said, newest first: a mark for the channel, the subject, a line on it, and when. */
function Said({ touches, now, empty, onLink }: { touches: readonly Touch[]; now: Date; empty: string; onLink: (url: string) => void }) {
  const [every, setEvery] = useState(false)
  const shown = every ? touches : touches.slice(0, TOUCHES_SHOWN)
  if (touches.length === 0) return <p className="board-empty">{empty}</p>
  return (
    <>
      <ul className="said">
        {shown.map((touch) => {
          const link = touchLink(touch)
          const body = (
            <>
              <span className="said-mark">
                <Icon name={channelIcon(touch.channel)} size={14} />
              </span>
              <span className="said-words">
                <span className="said-title">{touch.title || "No subject"}</span>
                {touch.summary && <span className="said-summary">{touch.summary}</span>}
              </span>
              <span className="said-when" title={dayText(touch.at, now)}>
                {[isOutward(touch) ? "Sent" : "", agoText(touch.at, now)].filter(Boolean).join(" ")}
              </span>
            </>
          )
          return (
            <li key={touch.id}>
              {link ? (
                <button type="button" className="said-row is-link" onClick={() => onLink(link)} aria-label={`${touch.title || "No subject"}. Opens the thread.`}>
                  {body}
                </button>
              ) : (
                <div className="said-row">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      {touches.length > TOUCHES_SHOWN && (
        <button type="button" className="view-more" aria-expanded={every} onClick={() => setEvery(!every)}>
          {every ? "Show fewer" : `Show all ${touches.length}`}
        </button>
      )}
    </>
  )
}

function Frame({ title, onTitle, sub, backLabel, onBack, actions, facts, side }: { title: string; onTitle: (next: string) => Promise<WriteResult>; sub: string; backLabel: string; onBack: () => void; actions: ReactNode; facts: ReactNode; side: ReactNode }) {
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
      <div className="card-columns">
        <section className="panel card-facts" aria-label="Details">
          {facts}
        </section>
        <div className="card-side">{side}</div>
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
  onLink: (url: string) => void
  onNotion: (row: Row) => void
}) {
  const touches = touchesOfPerson(book, person)
  const deals = dealsOf(book, person)
  const set = (properties: Parameters<Row["update"]>[0]["properties"]) => person.row.update({ properties })
  return (
    <Frame
      title={person.name}
      onTitle={(next) => set({ title: title(next) })}
      sub={[person.job, companyOfPerson(book, person)].filter(Boolean).join(", ")}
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
      facts={
        <>
          <Field icon="mail" label="Email" kind="email" value={person.email} placeholder="Add an address" onSave={(next) => set({ email: { type: "email", email: next || null } })} />
          <Field icon="phone" label="Phone" kind="tel" value={person.phone} placeholder="Add a number" onSave={(next) => set({ phone: { type: "phone_number", phoneNumber: next || null } })} />
          <Field icon="role" label="Role" value={person.job} placeholder="What they do" onSave={(next) => set({ job: words(next) })} />
          <Choice icon="clock" label="Lifecycle" value={person.lifecycle} options={lifecycles.map((name) => ({ name, label: name }))} onSave={(next) => void set({ lifecycle: statusWrite(next) })} />
          <Field icon="note" label="About" long value={person.bio} placeholder="A few words about them" onSave={(next) => set({ bio: words(next) })} />
        </>
      }
      side={
        <>
          <section aria-label="Deals">
            <h2 className="board-heading">
              <Icon name="board" /> Deals
              {deals.length > 0 && <span className="board-count">{deals.length}</span>}
            </h2>
            {deals.length === 0 ? (
              <p className="board-empty">
                None yet.
                <button type="button" className="empty-step" onClick={() => onNewDeal(person)}>
                  Start one
                </button>
              </p>
            ) : (
              <ul className="board-cards">
                {deals.map((deal) => (
                  <li key={deal.id}>
                    <button type="button" className="board-card home-card" onClick={() => onDeal(deal)}>
                      <span className="board-card-title">{dealName(deal)}</span>
                      <span className="board-card-note">{[stageLabel(deal.stage), money(deal.value)].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-label="What has been said">
            <h2 className="board-heading">
              <Icon name="mail" /> Said
              {touches.length > 0 && <span className="board-count">{touches.length}</span>}
            </h2>
            <Said touches={touches} now={now} empty={person.email ? "Nothing logged in Notion yet. Find in Gmail shows every thread." : "Nothing logged yet."} onLink={onLink} />
          </section>
        </>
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
  onLink: (url: string) => void
  onNotion: (row: Row) => void
}) {
  const people = peopleOf(book, deal)
  const touches = touchesOfDeal(book, deal)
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
      facts={
        <>
          <Choice icon="board" label="Stage" value={deal.stage} options={stages} onSave={(next) => onStage(deal, next)} />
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
        </>
      }
      side={
        <>
          <section aria-label="People">
            <h2 className="board-heading">
              <Icon name="people" /> People
              {people.length > 0 && <span className="board-count">{people.length}</span>}
            </h2>
            {people.length === 0 ? (
              <p className="board-empty">Nobody is linked to this deal yet. Link someone in Notion.</p>
            ) : (
              <ul className="board-cards">
                {people.map((person) => (
                  <li key={person.id}>
                    <button type="button" className="board-card home-card" onClick={() => onPerson(person)}>
                      <span className="home-result-name">
                        <Icon name="person" size={14} />
                        <span className="board-card-title">{personName(person)}</span>
                      </span>
                      <span className="board-card-note">{[person.job, person.email].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-label="What has been said">
            <h2 className="board-heading">
              <Icon name="mail" /> Said
              {touches.length > 0 && <span className="board-count">{touches.length}</span>}
            </h2>
            <Said touches={touches} now={now} empty="Nothing logged yet." onLink={onLink} />
          </section>
        </>
      }
    />
  )
}
