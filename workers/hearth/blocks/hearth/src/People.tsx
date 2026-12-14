import { useEffect, useMemo, useRef, useState } from "react"
import { LIST_SHOWN } from "./config"
import type { Book, Person } from "./crm"
import { agoText, peopleList, personName } from "./crm"
import { Icon, PlusIcon } from "./icons"
import { pickable } from "./Picker"
import type { Row } from "./rows"

/** Where things stand with someone, when a person has said: the default a new row is given says nothing. */
const standing = (lifecycle: string): string => (lifecycle === "New Lead" ? "" : lifecycle)

/**
 * The people. By default only those in play: someone with a deal, something
 * logged, or a lifecycle a person chose. A contacts list fills with names
 * that were added and never taken further; they are one press away under
 * "Everyone", and typing a name finds anyone.
 */
export function People({
  book,
  now,
  quiet,
  onOpen,
  onAdd,
}: {
  book: Book<Row, Row>
  now: Date
  quiet: string | null
  onOpen: (person: Person<Row>) => void
  /** Make a person from a name. Resolves true once Notion has taken it. */
  onAdd: (name: string) => Promise<boolean>
}) {
  const [query, setQuery] = useState("")
  const [everyone, setEveryone] = useState(false)
  const [every, setEvery] = useState(false)
  const [adding, setAdding] = useState(false)
  const [failed, setFailed] = useState(false)
  const lines = useMemo(() => peopleList(book, query, everyone), [book, query, everyone])
  const inPlay = useMemo(() => peopleList(book, "", false).length, [book])
  const shown = every || query ? lines.slice(0, 200) : lines.slice(0, LIST_SHOWN)
  const wanted = query.trim()
  // "/" puts the cursor in the search, as it does in most tools, unless something is already being typed in.
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement | null
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || (at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName))) return
      event.preventDefault()
      field.current?.focus()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const add = async () => {
    if (!wanted || adding) return
    setAdding(true)
    setFailed(false)
    const made = await onAdd(wanted).catch(() => false)
    setAdding(false)
    setFailed(!made)
    if (made) setQuery("")
  }

  return (
    <div className="view is-scratch">
      <header className="view-head">
        <h1 className="view-title">People</h1>
        <div className="ways" role="tablist" aria-label="Which people">
          <button type="button" role="tab" aria-selected={!everyone} className={everyone ? "way" : "way is-on"} onClick={() => setEveryone(false)}>
            <Icon name="people" size={14} /> In play
            {inPlay > 0 && <span className="menu-count">{inPlay}</span>}
          </button>
          <button type="button" role="tab" aria-selected={everyone} className={everyone ? "way is-on" : "way"} onClick={() => setEveryone(true)}>
            Everyone
            {book.people.length > 0 && <span className="menu-count">{book.people.length}</span>}
          </button>
        </div>
      </header>

      <div className="scratch-add">
        <Icon name="search" />
        <input
          ref={field}
          className="scratch-input"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setFailed(false)
          }}
          placeholder="Find someone"
          aria-label="Find a person by name, company or email"
          readOnly={adding}
        />
      </div>
      {failed && (
        <p className="board-empty is-wrong" role="alert">
          Not added, and still in the field. Try again.
        </p>
      )}

      {lines.length === 0 ? (
        <p className="board-empty">
          {quiet ?? (wanted ? `Nobody called “${wanted}”.` : "People with a deal or a conversation show here.")}
          {quiet === null && wanted && (
            <button type="button" className="empty-step" onClick={() => void add()}>
              <PlusIcon /> Add {wanted}
            </button>
          )}
        </p>
      ) : (
        <ul className="scratch-list people">
          {shown.map(({ person, company, last, open }) => (
            <li
              key={person.id}
              className="scratch-row person-row"
              {...pickable({ id: person.row.id, remove: () => person.row.remove(), restore: () => person.row.restore(), open: async () => onOpen(person) }, "person")}
              onClick={() => onOpen(person)}
            >
              <span className={open ? "person-mark is-open" : "person-mark"}>
                <Icon name="person" size={15} />
              </span>
              <button type="button" className="scratch-idea person-name">
                {personName(person)}
                {(standing(person.lifecycle) || person.job || company) && <span className="person-where">{[standing(person.lifecycle), [person.job, company].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>}
              </button>
              {last && <span className="person-last">{agoText(last, now)}</span>}
            </li>
          ))}
        </ul>
      )}
      {!query && lines.length > LIST_SHOWN && (
        <button type="button" className="view-more" aria-expanded={every} onClick={() => setEvery(!every)}>
          {every ? "Show fewer" : `Show all ${lines.length}`}
        </button>
      )}
    </div>
  )
}
