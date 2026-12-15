import type { ReactNode } from "react"
import { useMemo, useState } from "react"
import { withCommas } from "./analytics"
import type { Seed } from "./Dashboard"
import type { MetricName, SectionName } from "./icons"
import { MetricIcon, NetworkIcons, OutIcon, PlusIcon, SectionIcon } from "./icons"
import type { Planned, Sent as SentEntry } from "./periods"
import { byDay, clock, monthGrid, monthName, planByDay, sentList } from "./periods"
import type { Board as BoardPlan, Post, Result } from "./posts"
import { postName } from "./posts"
import type { Row } from "./rows"

/**
 * Two more ways of looking over the posts, beside the board: the calendar
 * (what is planned, so a gap in the week can be seen) and what has been sent
 * (each post whole, under the day it went out, with what it did).
 */

export type Way = "board" | "calendar" | "sent"

const WAYS: { way: Way; icon: SectionName; label: string }[] = [
  { way: "board", icon: "board", label: "Board" },
  { way: "calendar", icon: "calendar", label: "Calendar" },
  { way: "sent", icon: "done", label: "Sent" },
]

/** The switch between the three, in each one's heading. The chosen one is marked by a line under it. */
export function Ways({ way, onWay }: { way: Way; onWay: (way: Way) => void }) {
  return (
    <div className="ways" role="group" aria-label="Ways to see your posts">
      {WAYS.map((option) => (
        <button key={option.way} type="button" className={option.way === way ? "way is-on" : "way"} aria-pressed={option.way === way} onClick={() => onWay(option.way)}>
          <SectionIcon name={option.icon} size={14} />
          {option.label}
        </button>
      ))}
    </div>
  )
}

// ── Sent ─────────────────────────────────────────────────────────────────────

/** How many posts show before "Show earlier", and how many more each press brings. */
const SENT_SHOWN = 12
const SENT_MORE = 24
/** Past this a post's words are folded, with the rest one press away. */
const LONG_WORDS = 480

const percent = (value: number) => `${value.toFixed(1)}%`

/** One figure with its mark. Only figures that have something to say are shown. */
function Did({ icon, label, value }: { icon: MetricName; label: string; value: string }) {
  return (
    <span className="did">
      <MetricIcon name={icon} size={14} />
      <span className="sr-only">{label}: </span>
      {value}
    </span>
  )
}

export function Sent({
  published,
  results,
  now,
  quiet,
  ways,
  onOpen,
  onPick,
  onLive,
  onAgain,
}: {
  /** Every post written here that has gone out. */
  published: readonly Post<Row>[]
  results: readonly Result[]
  now: Date
  quiet: string | null
  ways: ReactNode
  onOpen: (post: Post<Row>) => void
  /** A post that was not written here: show what the analytics hold. */
  onPick: (result: Result) => void
  onLive: (url: string) => void
  onAgain: (seed: Seed) => void
}) {
  const [count, setCount] = useState(SENT_SHOWN)
  const [unfolded, setUnfolded] = useState<readonly string[]>([])
  const all = useMemo(() => sentList(published, results), [published, results])
  const days = useMemo(() => byDay(all.slice(0, count), now), [all, count, now.getDate()])
  const open = (sent: SentEntry<Post<Row>>) => (sent.post ? onOpen(sent.post) : sent.results[0] && onPick(sent.results[0]))

  return (
    <div className="view">
      <header className="view-head">
        <h1 className="view-title">Sent</h1>
        {ways}
      </header>
      {all.length === 0 ? (
        <p className="board-empty">{quiet ?? "Posts that have gone out show here, under the day they went."}</p>
      ) : (
        <div className="panel sent">
          {days.map((day) => (
            <section key={day.key} className="sent-day" aria-label={day.label}>
              <h2 className="sent-date">{day.label}</h2>
              <ul className="sent-list">
                {day.entries.map((sent) => {
                  const long = sent.words.length > LONG_WORDS
                  const whole = unfolded.includes(sent.key)
                  const name = sent.post ? postName(sent.post) : sent.words.slice(0, 60)
                  return (
                    <li key={sent.key} className="sent-item">
                      <span className="sent-time">{clock(sent.at)}</span>
                      <div className="sent-body">
                        <button type="button" className="sent-open" onClick={() => open(sent)} aria-label={`Open “${name}”`}>
                          <NetworkIcons channels={sent.channels} />
                          <span className={long && !whole ? "sent-words is-folded" : "sent-words"}>{sent.words || "No words recorded."}</span>
                        </button>
                        {long && (
                          <button
                            type="button"
                            className="view-more sent-fold"
                            aria-expanded={whole}
                            onClick={() => setUnfolded((current) => (whole ? current.filter((key) => key !== sent.key) : [...current, sent.key]))}
                          >
                            {whole ? "Show less" : "Show all of it"}
                          </button>
                        )}
                        {sent.post?.media && <img className="sent-thumb" src={sent.post.media} alt="" loading="lazy" />}
                        <div className="sent-foot">
                          <span className="sent-did">
                            {sent.results.length === 0 ? (
                              <span className="did is-none">No figures yet</span>
                            ) : (
                              <>
                                {sent.seen && sent.impressions > 0 && <Did icon="impressions" label="Impressions" value={withCommas(sent.impressions)} />}
                                {sent.reactions > 0 && <Did icon="reactions" label="Reactions" value={withCommas(sent.reactions)} />}
                                {sent.comments > 0 && <Did icon="comments" label="Comments" value={withCommas(sent.comments)} />}
                                {sent.reposts > 0 && <Did icon="reposts" label="Reposts" value={withCommas(sent.reposts)} />}
                                {sent.engagement !== undefined && sent.engagement > 0 && <Did icon="engagement" label="Engagement rate" value={percent(sent.engagement)} />}
                                {!(sent.impressions > 0 || sent.reactions > 0 || sent.comments > 0 || sent.reposts > 0) && <span className="did is-none">Nothing yet</span>}
                              </>
                            )}
                          </span>
                          <span className="sent-acts">
                            {sent.url && (
                              <button type="button" className="again" onClick={() => onLive(sent.url ?? "")} aria-label={`See “${name}” where it was posted`}>
                                <OutIcon />
                                See it live
                              </button>
                            )}
                            <button
                              type="button"
                              className="again"
                              onClick={() => onAgain({ copy: sent.words, channels: sent.channels, firstComment: sent.post?.firstComment ?? "" })}
                              aria-label={`Use “${name}” again`}
                            >
                              <MetricIcon name="reposts" size={14} />
                              Use again
                            </button>
                          </span>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {all.length > count && (
            <button type="button" className="dash-more" onClick={() => setCount(count + SENT_MORE)}>
              Show earlier
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── Calendar ─────────────────────────────────────────────────────────────────

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const FULL_WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
/** How many posts a day shows before the rest fold into a count. */
const DAY_SHOWN = 3

const KINDS: Record<Planned<unknown>["kind"], { icon: SectionName; said: string }> = {
  queued: { icon: "out", said: "Going out" },
  sent: { icon: "done", said: "Sent" },
  draft: { icon: "draft", said: "Draft" },
}

export function Calendar({
  board,
  now,
  quiet,
  ways,
  onOpen,
  onNew,
}: {
  board: BoardPlan<Post<Row>>
  now: Date
  quiet: string | null
  ways: ReactNode
  onOpen: (post: Post<Row>) => void
  /** Start a post for a day, given as "2026-12-16". */
  onNew: (day: string) => void
}) {
  // Months from this one: 0 is now, 1 is next month, -1 the one before.
  const [away, setAway] = useState(0)
  const [wide, setWide] = useState<string | null>(null)
  const year = now.getFullYear()
  const month = now.getMonth() + away
  const weeks = useMemo(() => monthGrid(year, month, now), [year, month, now.getDate()])
  const plan = useMemo(() => planByDay(board), [board])
  const today = weeks.flat().find((day) => day.today)?.iso ?? ""
  const todayIso = `${year}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`

  return (
    <div className="view">
      <header className="view-head">
        <h1 className="view-title">Calendar</h1>
        {ways}
      </header>
      <div className="panel cal">
        <div className="cal-head">
          <h2 className="cal-month" aria-live="polite">
            {monthName(year, month)}
          </h2>
          <span className="cal-steps">
            {away !== 0 && (
              <button type="button" className="again" onClick={() => setAway(0)}>
                This month
              </button>
            )}
            <button type="button" className="cal-step" aria-label="The month before" onClick={() => setAway(away - 1)}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" className="cal-step" aria-label="The month after" onClick={() => setAway(away + 1)}>
              <span aria-hidden="true">›</span>
            </button>
          </span>
        </div>
        {quiet !== null && <p className="board-empty">{quiet}</p>}
        <div className="cal-grid" role="grid" aria-label={monthName(year, month)}>
          <div className="cal-row is-names" role="row">
            {WEEKDAYS.map((name, index) => (
              <span key={name} className="cal-name" role="columnheader" aria-label={FULL_WEEKDAYS[index]}>
                {name}
              </span>
            ))}
          </div>
          {weeks.map((week) => (
            <div key={week[0].iso} className="cal-row" role="row">
              {week.map((day, index) => {
                const items = plan.get(day.iso) ?? []
                const shown = wide === day.iso ? items : items.slice(0, DAY_SHOWN)
                const ahead = day.iso >= todayIso
                const classes = ["cal-cell", day.inMonth ? "" : "is-out", day.today ? "is-today" : "", items.length === 0 ? "is-empty" : ""].filter(Boolean).join(" ")
                return (
                  <div key={day.iso} className={classes} role="gridcell" aria-current={day.iso === today ? "date" : undefined}>
                    <span className="cal-date">
                      <span className="cal-long">{WEEKDAYS[index]} </span>
                      {day.day}
                      {day.today && <span className="sr-only"> today</span>}
                    </span>
                    {shown.map((item) => (
                      <button
                        key={item.post.id}
                        type="button"
                        className={`cal-post is-${item.kind}`}
                        onClick={() => onOpen(item.post)}
                        aria-label={`${KINDS[item.kind].said}${item.time ? ` at ${item.time}` : ""}: ${postName(item.post)}`}
                      >
                        <SectionIcon name={KINDS[item.kind].icon} size={12} />
                        {item.time && <span className="cal-time">{item.time}</span>}
                        <span className="cal-words">{postName(item.post)}</span>
                      </button>
                    ))}
                    {items.length > shown.length && (
                      <button type="button" className="cal-rest" onClick={() => setWide(day.iso)}>
                        {items.length - shown.length} more
                      </button>
                    )}
                    {ahead && (
                      <button type="button" className="cal-add" onClick={() => onNew(day.iso)} aria-label={`Start a post for ${FULL_WEEKDAYS[index]} ${day.day}`}>
                        <PlusIcon />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
