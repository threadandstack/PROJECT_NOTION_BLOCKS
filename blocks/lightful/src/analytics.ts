import type { Result } from "./posts"

/**
 * The sums behind the analytics view: totals, a year of months, the split by
 * channel and the posts that did best. Pure, so the view only draws.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const pad = (value: number) => String(value).padStart(2, "0")

/** Only posts that went out count. A row with no status is taken as sent. */
export const isSent = (result: Result): boolean => !result.status || result.status === "sent"

/** "2026-07" for a stored day or instant. A day is read as written; an instant, in the reader's own time. */
export function monthKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(0, 7)
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "" : `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

export type ChannelShare = { name: string; posts: number; impressions: number }

export type MonthPoint = {
  key: string
  /** "Jul", and "Jan 26" where the year turns, so the axis says which year. */
  label: string
  /** "July 2026". */
  name: string
  /** The month still running: its figures are only so far. */
  current: boolean
  posts: number
  impressions: number
  /** The mean of the posts that have a rate; undefined when none do. */
  engagement?: number
  channels: ChannelShare[]
}

const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

export function shares(results: readonly Result[]): ChannelShare[] {
  const byName = new Map<string, ChannelShare>()
  for (const result of results) {
    const name = result.channel || "No channel"
    const share = byName.get(name) ?? { name, posts: 0, impressions: 0 }
    share.posts += 1
    share.impressions += result.impressions
    byName.set(name, share)
  }
  return [...byName.values()]
}

export function mean(values: readonly number[]): number | undefined {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined
}

/** The last `count` calendar months, oldest first, ending with the one `now` is in. Empty months are kept, as zeros. */
export function byMonth(results: readonly Result[], now: Date, count = 12): MonthPoint[] {
  const sent = results.filter((result) => isSent(result) && result.publishedAt)
  const points: MonthPoint[] = []
  for (let back = count - 1; back >= 0; back--) {
    const date = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const key = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
    const inMonth = sent.filter((result) => monthKey(result.publishedAt ?? "") === key)
    const turn = date.getMonth() === 0 || back === count - 1
    points.push({
      key,
      label: turn ? `${MONTHS[date.getMonth()]} ${String(date.getFullYear()).slice(2)}` : MONTHS[date.getMonth()],
      name: `${FULL_MONTHS[date.getMonth()]} ${date.getFullYear()}`,
      current: back === 0,
      posts: inMonth.length,
      impressions: inMonth.reduce((sum, result) => sum + result.impressions, 0),
      engagement: mean(inMonth.filter((result) => result.hasEngagement).map((result) => result.engagement)),
      channels: shares(inMonth).sort((a, b) => b.impressions - a.impressions || b.posts - a.posts),
    })
  }
  return points
}

export type Totals = { posts: number; impressions: number; reactions: number; engagement?: number }

/** Everything to date. */
export function totals(results: readonly Result[]): Totals {
  const sent = results.filter(isSent)
  return {
    posts: sent.length,
    impressions: sent.reduce((sum, result) => sum + result.impressions, 0),
    reactions: sent.reduce((sum, result) => sum + result.reactions, 0),
    engagement: mean(sent.filter((result) => result.hasEngagement).map((result) => result.engagement)),
  }
}

/** Posts per channel, most first. Past `max` channels the rest are folded into "Other". */
export function byChannel(results: readonly Result[], max = 6): ChannelShare[] {
  const all = shares(results.filter(isSent)).sort((a, b) => b.posts - a.posts || a.name.localeCompare(b.name))
  if (all.length <= max) return all
  const rest = all.slice(max - 1)
  return [
    ...all.slice(0, max - 1),
    { name: "Other", posts: rest.reduce((sum, share) => sum + share.posts, 0), impressions: rest.reduce((sum, share) => sum + share.impressions, 0) },
  ]
}

/** The most seen posts of the last `days`, most seen first. */
export function topPosts(results: readonly Result[], now: Date, days = 365, count = 10): Result[] {
  const since = now.getTime() - days * 86400000
  return results
    .filter((result) => isSent(result) && result.publishedAt && new Date(result.publishedAt).getTime() >= since && result.impressions > 0)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, count)
}

export type Scale = { max: number; ticks: number[] }

/** An axis from zero to a round number at or above `top`, in about `aim` round steps. */
export function niceScale(top: number, aim = 4): Scale {
  if (!(top > 0)) return { max: 1, ticks: [0, 1] }
  const rough = top / aim
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((unit) => unit * power).find((candidate) => candidate >= rough) ?? 10 * power
  const max = Math.ceil(top / step - 1e-9) * step
  const ticks: number[] = []
  for (let tick = 0; tick <= max + step / 2; tick += step) ticks.push(Number(tick.toPrecision(12)))
  return { max, ticks }
}

/** 28554 as "28,554". */
export function withCommas(value: number): string {
  return Math.round(value).toLocaleString("en-GB")
}

/** "8 Dec 2026" for a stored day or instant. */
export function dayText(value: string | undefined): string {
  if (!value) return ""
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value)
  return Number.isNaN(date.getTime()) ? "" : `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

// ── One post ─────────────────────────────────────────────────────────────────

/** The ids in the worker's record of a send: "Channel=id" on each line, or bare ids. */
export function bufferIdsOf(record: string): string[] {
  return record
    .split(/[\n,;]+/)
    .map((part) => part.slice(part.lastIndexOf("=") + 1).trim())
    .filter(Boolean)
}

/** The results that belong to a post: by Buffer's id, or failing that by the published post's address. */
export function resultsFor(post: { bufferIds: string; postUrl?: string }, results: readonly Result[]): Result[] {
  const ids = new Set(bufferIdsOf(post.bufferIds))
  const byId = results.filter((result) => result.bufferId && ids.has(result.bufferId))
  if (byId.length) return byId
  return post.postUrl ? results.filter((result) => result.url === post.postUrl) : []
}

/** The middle value, which one runaway post can't drag the way it drags an average. */
export function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export type Usual = { posts: number; impressions?: number; engagement?: number }

/** What a post on the same channel usually does: the median of the others sent in the last `days`. */
export function usualFor(result: Result, results: readonly Result[], now: Date, days = 365): Usual {
  const since = now.getTime() - days * 86400000
  const others = results.filter(
    (other) => other.id !== result.id && isSent(other) && other.channel === result.channel && other.publishedAt && new Date(other.publishedAt).getTime() >= since
  )
  return {
    posts: others.length,
    impressions: median(others.filter((other) => other.hasImpressions).map((other) => other.impressions)),
    engagement: median(others.filter((other) => other.hasEngagement).map((other) => other.engagement)),
  }
}

/** A post against the usual, in words. */
export function against(value: number, usual: number): string {
  if (!(usual > 0)) return value > 0 ? "Above your usual" : "About your usual"
  const ratio = value / usual
  if (ratio >= 2) return `${ratio.toFixed(1).replace(/\.0$/, "")}× your usual`
  if (ratio > 1.05) return `${Math.round((ratio - 1) * 100)}% above your usual`
  if (ratio < 0.95) return `${Math.round((1 - ratio) * 100)}% below your usual`
  return "About your usual"
}

/** The post, written here, that a result belongs to, if there is one. */
export function postFor<P extends { bufferIds: string; postUrl?: string }>(result: Result, posts: readonly P[]): P | undefined {
  return (
    posts.find((post) => result.bufferId !== "" && bufferIdsOf(post.bufferIds).includes(result.bufferId)) ??
    posts.find((post) => result.url !== undefined && post.postUrl === result.url)
  )
}
