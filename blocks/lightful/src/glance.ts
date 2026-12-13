import { isSent } from "./analytics.ts"
import type { Board, Post, Result, Summary } from "./posts.ts"
import { summarise } from "./posts.ts"

/**
 * The home screen's thinking: one sentence about where the posts are, the
 * last month beside the month before, and the weeks as a line. No React and
 * no SDK in here, so it can be tested.
 */

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"]
const count = (value: number, lower = false) => {
  const word = NUMBERS[value] ?? String(value)
  return lower ? word.toLowerCase() : word
}
const posts = (value: number) => (value === 1 ? "post" : "posts")

/**
 * The line at the top of the home screen: what needs a look first, then what
 * is going out, then what is being written. Only what there is gets a mention,
 * and the first mention names what is being counted: "Two posts going out,
 * three in draft."
 */
export function homeLine(board: Board<Post>): string {
  const parts: [number, string][] = []
  if (board.failed.length) parts.push([board.failed.length, board.failed.length === 1 ? "needs a look" : "need a look"])
  if (board.queued.length) parts.push([board.queued.length, "going out"])
  if (board.drafts.length) parts.push([board.drafts.length, "in draft"])
  if (parts.length === 0) {
    const waiting = board.ideas.length + board.held.length
    return waiting ? `Nothing in motion. ${count(waiting)} ${waiting === 1 ? "idea is" : "ideas are"} waiting on the scratchpad.` : "Nothing in motion. A clear desk."
  }
  return `${parts.map(([number, what], place) => (place === 0 ? `${count(number)} ${posts(number)} ${what}` : `${count(number, true)} ${what}`)).join(", ")}.`
}

export type Compared = { now: Summary; before: Summary }

/** The last `days` days beside the `days` before them. */
export function compare(results: readonly Result[], now: Date, days = 30): Compared {
  const earlier = new Date(now.getTime() - days * 86400000)
  const since = earlier.getTime() - days * 86400000
  const previous = results.filter((result) => {
    const at = result.publishedAt ? new Date(result.publishedAt).getTime() : NaN
    return at >= since && at < earlier.getTime()
  })
  return { now: summarise(results, now, days), before: summarise(previous, earlier, days) }
}

/**
 * How a figure moved against the period before, in words: "up 24%", "down
 * 8%", "level" when within 3%, and nothing at all when there was nothing
 * before to compare with.
 */
export function changeText(now: number, before: number): string {
  if (!(before > 0)) return ""
  const change = (now - before) / before
  if (Math.abs(change) < 0.03) return "level"
  const amount = Math.abs(change) >= 9.995 ? `${Math.round(Math.abs(change) + 1)}×` : `${Math.round(Math.abs(change) * 100)}%`
  return change > 0 ? `up ${amount}` : `down ${amount}`
}

/**
 * The last month against the one before, as a sentence. The figures themselves
 * are already at the top of the page, so Home says only how they moved.
 */
export function comparedLine({ now, before }: Compared, days = 30): string {
  if (before.posts === 0) return now.posts === 0 ? `Nothing has gone out in the last ${days} days.` : `Nothing went out in the ${days} days before, so there is nothing to compare with yet.`
  if (now.posts === 0) return `Nothing has gone out in the last ${days} days. The ${days} before had ${before.posts}.`
  const parts = [
    ["seen", changeText(now.impressions, before.impressions)],
    ["engagement", changeText(now.engagement, before.engagement)],
    ["posts", changeText(now.posts, before.posts)],
  ].filter(([, change]) => change)
  if (parts.length === 0) return ""
  const said = parts.map(([what, change], place) => `${place === 0 ? what[0].toUpperCase() + what.slice(1) : what} ${change}`)
  return `${said.join(", ")} on the ${days} days before.`
}

export type WeekPoint = { start: string; impressions: number; posts: number }

const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

/**
 * Impressions and posts for each of the last `weeks` weeks, oldest first.
 * Weeks start on Monday, and the last one is the week in progress.
 */
export function byWeek(results: readonly Result[], now: Date, weeks = 12): WeekPoint[] {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))
  const points: WeekPoint[] = Array.from({ length: weeks }, (_, index) => {
    const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * (weeks - 1 - index))
    return { start: isoDay(start), impressions: 0, posts: 0 }
  })
  const first = new Date(points[0].start + "T00:00:00").getTime()
  for (const result of results) {
    if (!result.publishedAt || !isSent(result)) continue
    const at = new Date(result.publishedAt).getTime()
    const index = Math.floor((at - first) / (7 * 86400000))
    if (index < 0 || index >= weeks || Number.isNaN(index)) continue
    points[index].impressions += result.impressions
    points[index].posts += 1
  }
  return points
}

/** The newest results that have gone out, for the home screen's short list. */
export function latest(results: readonly Result[], max = 4): Result[] {
  return results
    .filter((result) => result.publishedAt && isSent(result))
    .sort((one, other) => (other.publishedAt ?? "").localeCompare(one.publishedAt ?? ""))
    .slice(0, max)
}
