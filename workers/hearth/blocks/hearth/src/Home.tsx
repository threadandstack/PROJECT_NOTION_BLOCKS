import { QUIET_DAYS } from "./config"
import type { Book, Deal, Person, Touch } from "./crm"
import { agoText, comingUp, companyOfDeal, daysSince, dealName, glanceOf, heardLately, homeLine, isOutward, meetingAbout, meetingName, needsYou, personName, stageLabel, timeText, whenText } from "./crm"
import type { IconName } from "./icons"
import { channelIcon, GoIcon, Icon, PlusIcon } from "./icons"
import type { Row } from "./rows"
import { SILENT } from "./states"

/**
 * Where the page opens: the one thing worth knowing at a glance (is anything
 * waiting on you), then the few deals that are, and what was last said. Short
 * lists; the board and the people are one press away.
 */

function Lead({ icon, label, count, more, onMore }: { icon: IconName; label: string; count?: number; more: string; onMore: () => void }) {
  return (
    <h2 className="board-heading home-lead">
      <Icon name={icon} />
      {label}
      {count !== undefined && count > 0 && <span className="board-count">{count}</span>}
      <button type="button" className="home-more" onClick={onMore} aria-label={`Open ${more}`}>
        <GoIcon />
      </button>
    </h2>
  )
}

export function Home({
  book,
  now,
  quiet,
  onDeal,
  onPerson,
  onGo,
  onNewDeal,
}: {
  book: Book<Row, Row>
  now: Date
  /** Said in place of the lists while the deals are on their way, or can't be reached. */
  quiet: string | null
  onDeal: (deal: Deal<Row>) => void
  onPerson: (person: Person<Row>) => void
  onGo: (view: "pipeline" | "people") => void
  onNewDeal: () => void
}) {
  const glance = glanceOf(book, now, QUIET_DAYS)
  const waiting = needsYou(book, now, QUIET_DAYS)
  const lately = heardLately(book, 4)
  const coming = comingUp(book, now, 3)
  // A log that has not been written to for a month is said to be so, once, in place of passing old news off as new.
  const stale = lately.length > 0 && (daysSince(lately[0].at, now) ?? 0) > 30
  const who = (touch: Touch): Person<Row> | undefined => touch.people.flatMap((id) => (book.person.has(id) ? [book.person.get(id)!] : []))[0]

  return (
    <div className="view home">
      <header className="home-head">
        <h1 className="view-title">{quiet ?? homeLine(glance)}</h1>
      </header>

      <div className="home-columns">
        <div className="home-column">
          <section aria-label="Waiting on you">
            <Lead icon="look" label="Waiting on you" count={waiting.length > 4 ? waiting.length : undefined} more="the pipeline" onMore={() => onGo("pipeline")} />
            {waiting.length === 0 ? (
              <p className="board-empty">
                {quiet !== null ? SILENT : glance.open === 0 ? "Deals that go quiet show here." : "Nothing. Every open deal has been touched lately."}
                {quiet === null && glance.open === 0 && (
                  <button type="button" className="empty-step" onClick={onNewDeal}>
                    <PlusIcon /> Add a deal
                  </button>
                )}
              </p>
            ) : (
              <ul className="board-cards">
                {waiting.slice(0, 4).map(({ deal, why }) => (
                  <li key={deal.id}>
                    <button type="button" className="board-card home-card" onClick={() => onDeal(deal)}>
                      <span className="home-result-name">
                        <Icon name="board" size={14} />
                        <span className="board-card-title">{dealName(deal)}</span>
                      </span>
                      <span className="board-card-note">{[companyOfDeal(book, deal), stageLabel(deal.stage), why].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="home-column">
          {coming.length > 0 && (
            <section aria-label="Coming up">
              <h2 className="board-heading home-lead">
                <Icon name="calendar" />
                Coming up
              </h2>
              <ul className="board-cards">
                {coming.map((meeting) => {
                  const { deal, person } = meetingAbout(book, meeting)
                  return (
                    <li key={meeting.id}>
                      <button type="button" className="board-card home-card" disabled={!deal && !person} onClick={() => (deal ? onDeal(deal) : person && onPerson(person))}>
                        <span className="home-result-name">
                          <Icon name="calendar" size={14} />
                          <span className="board-card-title">{meetingName(meeting)}</span>
                        </span>
                        <span className="board-card-note">{[deal ? dealName(deal) : person ? personName(person) : "", [whenText(meeting.at, now), timeText(meeting.at)].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          <section aria-label="Last said">
            <Lead icon="mail" label="Last said" more="people" onMore={() => onGo("people")} />
            {lately.length === 0 ? (
              <p className="board-empty">{quiet !== null ? SILENT : "Emails and messages logged in Notion show here."}</p>
            ) : (
              <ul className="board-cards">
                {stale && <li className="board-empty home-stale">Nothing has been logged for {agoText(lately[0].at, now).replace(/ ago$/, "")}.</li>}
                {lately.map((touch) => {
                  const person = who(touch)
                  return (
                    <li key={touch.id}>
                      <button type="button" className="board-card home-card" disabled={!person} onClick={() => person && onPerson(person)}>
                        <span className="home-result-name">
                          <Icon name={channelIcon(touch.channel)} size={14} />
                          <span className="board-card-title">{touch.title || touch.summary || "No subject"}</span>
                        </span>
                        <span className="board-card-note">{[person ? `${isOutward(touch) ? "To" : "With"} ${personName(person)}` : "", agoText(touch.at, now)].filter(Boolean).join(" · ")}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
