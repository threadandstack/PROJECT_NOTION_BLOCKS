import type { MonthPoint } from "./analytics.ts"
import { bufferIdsOf, isSent, mean, shares } from "./analytics.ts"
import type { Post, Result } from "./posts.ts"

/**
 * The thinking behind three views, kept free of React so it can be tested:
 * the period Analytics looks at and how it compares with the one before,
 * the history of what has gone out, and the calendar of what is planned.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const FULL_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const pad = (value: number) => String(value).padStart(2, "0")

/** "2026-12-14" for a date, in the reader's own time. */
export const isoDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** When a stored day or instant is. A bare day is taken as its own midday, so it never slips to the day before. */
export function timeOf(value: string | undefined): number {
  if (!value) return NaN
  return (/^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value)).getTime()
}

// ── Periods ──────────────────────────────────────────────────────────────────

export type PeriodKey = "30d" | "13w" | "12m"

export type Period = {
  key: PeriodKey
  /** On the switch. */
  label: string
  /** Said once, beside the title. */
  said: string
  /** What the figures are compared with. */
  before: string
  /** What one point on the chart is. */
  each: string
}

export const PERIODS: readonly Period[] = [
  { key: "30d", label: "30 days", said: "Last 30 days", before: "the 30 days before", each: "Day" },
  { key: "13w", label: "3 months", said: "Last 13 weeks", before: "the 13 weeks before", each: "Week" },
  { key: "12m", label: "12 months", said: "Last 12 months", before: "the 12 months before", each: "Month" },
]

export const periodOf = (key: PeriodKey): Period => PERIODS.find((period) => period.key === key) ?? PERIODS[2]

/** One point on the chart: a day, a week or a month, from `start` up to but not including `end`. */
export type Span = { key: string; label: string; name: string; current: boolean; start: number; end: number }

/**
 * The spans of a period, oldest first, ending with the one `now` is in.
 * `back` moves the whole period earlier by its own length: 1 is the period
 * before, which is what the figures are compared with.
 */
export function spansOf(key: PeriodKey, now: Date, back = 0): Span[] {
  const spans: Span[] = []
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  if (key === "30d") {
    for (let index = 0; index < 30; index++) {
      const start = new Date(y, m, d - 29 + index - 30 * back)
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1)
      const turn = index === 0 || start.getDate() === 1
      spans.push({
        key: isoDay(start),
        label: turn ? `${start.getDate()} ${MONTHS[start.getMonth()]}` : String(start.getDate()),
        name: `${FULL_DAYS[start.getDay()]} ${start.getDate()} ${FULL_MONTHS[start.getMonth()]}`,
        current: back === 0 && index === 29,
        start: start.getTime(),
        end: end.getTime(),
      })
    }
    return spans
  }
  if (key === "13w") {
    const monday = d - ((now.getDay() + 6) % 7)
    for (let index = 0; index < 13; index++) {
      const start = new Date(y, m, monday - 7 * (12 - index) - 91 * back)
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7)
      spans.push({
        key: isoDay(start),
        label: `${start.getDate()} ${MONTHS[start.getMonth()]}`,
        name: `Week of ${start.getDate()} ${FULL_MONTHS[start.getMonth()]}`,
        current: back === 0 && index === 12,
        start: start.getTime(),
        end: end.getTime(),
      })
    }
    return spans
  }
  for (let index = 0; index < 12; index++) {
    const start = new Date(y, m - 11 + index - 12 * back, 1)
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1)
    const turn = start.getMonth() === 0 || index === 0
    spans.push({
      key: `${start.getFullYear()}-${pad(start.getMonth() + 1)}`,
      label: turn ? `${MONTHS[start.getMonth()]} ${String(start.getFullYear()).slice(2)}` : MONTHS[start.getMonth()],
      name: `${FULL_MONTHS[start.getMonth()]} ${start.getFullYear()}`,
      current: back === 0 && index === 11,
      start: start.getTime(),
      end: end.getTime(),
    })
  }
  return spans
}

/** The sent results that fall inside a run of spans. */
export function within(results: readonly Result[], spans: readonly Span[]): Result[] {
  if (spans.length === 0) return []
  const from = spans[0].start
  const to = spans[spans.length - 1].end
  return results.filter((result) => {
    if (!isSent(result)) return false
    const at = timeOf(result.publishedAt)
    return at >= from && at < to
  })
}

/** The chart's points: each span with what went out in it. Empty spans are kept, as zeros. */
export function pointsFor(results: readonly Result[], spans: readonly Span[]): MonthPoint[] {
  const sent = within(results, spans)
  return spans.map((span) => {
    const inside = sent.filter((result) => {
      const at = timeOf(result.publishedAt)
      return at >= span.start && at < span.end
    })
    return {
      key: span.key,
      label: span.label,
      name: span.name,
      current: span.current,
      posts: inside.length,
      impressions: inside.reduce((sum, result) => sum + result.impressions, 0),
      engagement: mean(inside.filter((result) => result.hasEngagement).map((result) => result.engagement)),
      channels: shares(inside).sort((a, b) => b.impressions - a.impressions || b.posts - a.posts),
    }
  })
}

/**
 * How a count moved against the period before. A percentage of a small
 * number misleads (8 comments falling to 5 is "down 38%"), so below `floor`
 * the plain difference is given instead. Nothing before means nothing to say.
 */
export function moved(now: number, before: number, floor: number): string {
  if (!(before > 0)) return ""
  if (before < floor) {
    const difference = Math.round(now - before)
    return difference === 0 ? "level" : difference > 0 ? `+${difference}` : `−${-difference}`
  }
  const change = (now - before) / before
  if (Math.abs(change) < 0.03) return "level"
  const amount = Math.abs(change) >= 9.995 ? `${Math.round(Math.abs(change) + 1)}×` : `${Math.round(Math.abs(change) * 100)}%`
  return change > 0 ? `up ${amount}` : `down ${amount}`
}

/** How a rate moved, in points of a per cent: a percentage of a percentage reads as nonsense. */
export function movedRate(now: number | undefined, before: number | undefined): string {
  if (now === undefined || before === undefined) return ""
  const difference = now - before
  if (Math.abs(difference) < 0.05) return "level"
  return `${difference > 0 ? "+" : "−"}${Math.abs(difference).toFixed(1)} pts`
}

// ── Narrowing ────────────────────────────────────────────────────────────────

type Linked = Pick<Post, "bufferIds" | "postUrl">

/** Finds the post written here that a result belongs to, without searching every post each time. */
export function linker<P extends Linked>(posts: readonly P[]): (result: Result) => P | undefined {
  const byId = new Map<string, P>()
  const byUrl = new Map<string, P>()
  for (const post of posts) {
    for (const id of bufferIdsOf(post.bufferIds)) if (!byId.has(id)) byId.set(id, post)
    if (post.postUrl && !byUrl.has(post.postUrl)) byUrl.set(post.postUrl, post)
  }
  return (result) => (result.bufferId ? byId.get(result.bufferId) : undefined) ?? (result.url ? byUrl.get(result.url) : undefined)
}

/** The channels that have sent anything, busiest first. */
export function channelsOf(results: readonly Result[]): string[] {
  return shares(results.filter(isSent))
    .filter((share) => share.name !== "No channel")
    .sort((a, b) => b.posts - a.posts || a.name.localeCompare(b.name))
    .map((share) => share.name)
}

/** The campaigns that have at least one post with figures. */
export function campaignsOf<P extends Linked & Pick<Post, "campaign">>(results: readonly Result[], posts: readonly P[]): string[] {
  const find = linker(posts)
  const names = new Set<string>()
  for (const result of results) {
    const campaign = find(result)?.campaign
    if (campaign) names.add(campaign)
  }
  return [...names].sort((a, b) => a.localeCompare(b))
}

/** Results narrowed to one channel, one campaign, or both. An empty name means "all". */
export function narrow<P extends Linked & Pick<Post, "campaign">>(results: readonly Result[], posts: readonly P[], channel: string, campaign: string): Result[] {
  if (!channel && !campaign) return [...results]
  const find = campaign ? linker(posts) : undefined
  return results.filter((result) => (!channel || result.channel === channel) && (!find || find(result)?.campaign === campaign))
}

// ── The best posts ───────────────────────────────────────────────────────────

export type Measure = "impressions" | "engagement" | "posts"

/** What the best posts are ranked by, and what the list is called, for each figure that can be chosen. */
export const RANKS: Record<Measure, { title: string; unit: string }> = {
  impressions: { title: "Most seen", unit: "seen" },
  engagement: { title: "Most engaging", unit: "engaged" },
  posts: { title: "Most reacted to", unit: "reactions" },
}

/** A rate from a handful of views says little, so the most engaging posts need at least this many. */
const ENOUGH_SEEN = 20

/** The value a post is ranked by. */
export function rankValue(result: Result, measure: Measure): number {
  return measure === "impressions" ? result.impressions : measure === "engagement" ? result.engagement : result.reactions
}

/** The best posts by the chosen figure, best first. */
export function ranked(results: readonly Result[], measure: Measure, count = 10): Result[] {
  return results
    .filter((result) => {
      if (!isSent(result)) return false
      if (measure === "engagement") return result.hasEngagement && result.engagement > 0 && (!result.hasImpressions || result.impressions >= ENOUGH_SEEN)
      return rankValue(result, measure) > 0
    })
    .sort((a, b) => rankValue(b, measure) - rankValue(a, measure) || timeOf(b.publishedAt) - timeOf(a.publishedAt))
    .slice(0, count)
}

// ── What has gone out ────────────────────────────────────────────────────────

export type Sent<P> = {
  key: string
  /** The post as written here, when it was. */
  post?: P
  /** Its figures, one for each channel it went to. Empty until the first figures arrive. */
  results: Result[]
  at: number
  words: string
  channels: string[]
  url?: string
  impressions: number
  seen: boolean
  reactions: number
  comments: number
  reposts: number
  engagement?: number
}

type SentPost = Linked & Pick<Post, "id" | "title" | "copy" | "channels" | "sentAt">

/**
 * Everything that has gone out, newest first: posts written here with the
 * figures from every channel they went to, then anything the analytics know
 * of that was posted on the network itself.
 */
export function sentList<P extends SentPost>(published: readonly P[], results: readonly Result[]): Sent<P>[] {
  const find = linker(published)
  const mine = new Map<string, Result[]>()
  const loose: Result[] = []
  for (const result of results) {
    if (!isSent(result)) continue
    const post = find(result)
    if (!post) loose.push(result)
    else mine.set(post.id, [...(mine.get(post.id) ?? []), result])
  }
  const entry = (key: string, post: P | undefined, own: Result[]): Sent<P> => {
    const rated = own.filter((result) => result.hasEngagement)
    const times = own.map((result) => timeOf(result.publishedAt)).filter((time) => !Number.isNaN(time))
    const sentAt = timeOf(post?.sentAt)
    return {
      key,
      post,
      results: own,
      at: !Number.isNaN(sentAt) ? sentAt : times.length ? Math.min(...times) : NaN,
      words: (post?.copy || own.find((result) => result.postText)?.postText || post?.title || own[0]?.title || "").trim(),
      channels: post?.channels.length ? post.channels : [...new Set(own.map((result) => result.channel || result.service).filter(Boolean))],
      url: post?.postUrl ?? own.find((result) => result.url)?.url,
      impressions: own.reduce((sum, result) => sum + result.impressions, 0),
      seen: own.some((result) => result.hasImpressions),
      reactions: own.reduce((sum, result) => sum + result.reactions, 0),
      comments: own.reduce((sum, result) => sum + result.comments, 0),
      reposts: own.reduce((sum, result) => sum + (result.reposts ?? 0), 0),
      engagement: mean(rated.map((result) => result.engagement)),
    }
  }
  return [...published.map((post) => entry(post.id, post, mine.get(post.id) ?? [])), ...loose.map((result) => entry(result.id, undefined, [result]))]
    .filter((sent) => !Number.isNaN(sent.at))
    .sort((a, b) => b.at - a.at)
}

export type SentDay<P> = { key: string; label: string; entries: Sent<P>[] }

/** "Today", "Yesterday", "Saturday 12 December", and the year once it is not this one. */
export function dayLabel(time: number, now: Date): string {
  const date = new Date(time)
  const start = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const days = Math.round((start(now) - start(date)) / 86400000)
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  const said = `${FULL_DAYS[date.getDay()]} ${date.getDate()} ${FULL_MONTHS[date.getMonth()]}`
  return date.getFullYear() === now.getFullYear() ? said : `${said} ${date.getFullYear()}`
}

/** What has gone out, gathered under the day it went. */
export function byDay<P>(entries: readonly Sent<P>[], now: Date): SentDay<P>[] {
  const days: SentDay<P>[] = []
  for (const sent of entries) {
    const key = isoDay(new Date(sent.at))
    const last = days[days.length - 1]
    if (last?.key === key) last.entries.push(sent)
    else days.push({ key, label: dayLabel(sent.at, now), entries: [sent] })
  }
  return days
}

/** "09:19" for a time, in the reader's own zone. */
export function clock(time: number): string {
  const date = new Date(time)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// ── The calendar ─────────────────────────────────────────────────────────────

export type CalendarDay = { iso: string; day: number; inMonth: boolean; today: boolean }

/** The weeks of a month, Monday first, filled out with the days either side. `month` counts from 0. */
export function monthGrid(year: number, month: number, now: Date): CalendarDay[][] {
  const first = new Date(year, month, 1)
  const lead = (first.getDay() + 6) % 7
  const today = isoDay(now)
  const weeks: CalendarDay[][] = []
  for (let cell = 0; ; cell += 7) {
    const week: CalendarDay[] = []
    for (let index = 0; index < 7; index++) {
      const date = new Date(year, month, 1 - lead + cell + index)
      const iso = isoDay(date)
      week.push({ iso, day: date.getDate(), inMonth: date.getMonth() === month, today: iso === today })
    }
    if (cell > 0 && !week[0].inMonth) break
    weeks.push(week)
  }
  return weeks
}

/** "December 2026". */
export const monthName = (year: number, month: number) => `${FULL_MONTHS[((month % 12) + 12) % 12]} ${year + Math.floor(month / 12)}`

export type Planned<P> = {
  post: P
  /** Going out, already out, or only pencilled in on a draft. */
  kind: "queued" | "sent" | "draft"
  at: number
  /** "09:30", or nothing for a post with a day but no time. */
  time: string
}

type BoardLike<P> = { drafts: readonly P[]; held: readonly P[]; queued: readonly P[]; published: readonly P[] }

/** Every post that has a day, under that day, earliest first. */
export function planByDay<P extends Pick<Post, "publishAt" | "sentAt">>(board: BoardLike<P>): Map<string, Planned<P>[]> {
  const days = new Map<string, Planned<P>[]>()
  const add = (post: P, kind: Planned<P>["kind"], value: string | undefined) => {
    const at = timeOf(value)
    if (Number.isNaN(at)) return
    const key = isoDay(new Date(at))
    const bare = /^\d{4}-\d{2}-\d{2}$/.test(value ?? "")
    days.set(key, [...(days.get(key) ?? []), { post, kind, at, time: bare ? "" : clock(at) }])
  }
  for (const post of board.queued) add(post, "queued", post.publishAt)
  for (const post of board.published) add(post, "sent", post.sentAt ?? post.publishAt)
  for (const post of [...board.drafts, ...board.held]) add(post, "draft", post.publishAt)
  for (const list of days.values()) list.sort((a, b) => a.at - b.at)
  return days
}
