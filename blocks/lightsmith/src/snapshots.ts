/**
 * How a post grew after it went out, from the dated snapshots the analytics
 * worker keeps of it. No React and no SDK in here, so it can be tested.
 *
 * A snapshot is the post's running totals on the day it was taken. Totals only
 * ever climb, so where two snapshots share a day the larger is the later one.
 */

export type SnapshotRow = { id: string; propertiesByKey: Record<string, unknown> }

export type Snapshot = {
  /** The day it was taken, as Notion gives it: "2026-12-12", or an instant. */
  at: string
  impressions?: number
  reactions?: number
  comments?: number
}

const figure = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined)

export function toSnapshots(rows: readonly SnapshotRow[]): Snapshot[] {
  return rows.flatMap((row) => {
    const p = row.propertiesByKey
    const at = typeof p.capturedAt === "string" ? p.capturedAt : ""
    return at ? [{ at, impressions: figure(p.impressions), reactions: figure(p.reactions), comments: figure(p.comments) }] : []
  })
}

export type GrowthPoint = { day: string; value: number }

export type Growth = {
  /** What is counted: impressions where the network reports them, else reactions. */
  measure: "impressions" | "reactions"
  /** One point a day, oldest first, never falling. */
  points: GrowthPoint[]
}

const dayOf = (at: string) => at.slice(0, 10)

/**
 * The line to draw for a post, or nothing when there are fewer than two days
 * to join. A day's figure is the largest taken that day, and a figure lower
 * than the day before (a correction by the network) is held level rather than
 * drawn as a dip.
 */
export function growthOf(snapshots: readonly Snapshot[]): Growth | undefined {
  const measure: Growth["measure"] = snapshots.some((snapshot) => (snapshot.impressions ?? 0) > 0) ? "impressions" : "reactions"
  const byDay = new Map<string, number>()
  for (const snapshot of snapshots) {
    const value = snapshot[measure]
    if (value === undefined) continue
    const day = dayOf(snapshot.at)
    byDay.set(day, Math.max(byDay.get(day) ?? 0, value))
  }
  const points: GrowthPoint[] = []
  for (const day of [...byDay.keys()].sort()) {
    const value = Math.max(byDay.get(day) ?? 0, points.at(-1)?.value ?? 0)
    points.push({ day, value })
  }
  return points.length >= 2 ? { measure, points } : undefined
}

/** Whole days from one "YYYY-MM-DD" to another. */
export function daysApart(from: string, to: string): number {
  const [fy, fm, fd] = from.slice(0, 10).split("-").map(Number)
  const [ty, tm, td] = to.slice(0, 10).split("-").map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000)
}

/**
 * One line about the shape of the growth: how much of it came in the first
 * days. "Most of it in the first 2 days" is a spike; "Still climbing" is a slow
 * burn. Nothing when the post has not grown at all.
 */
export function growthNote(growth: Growth): string {
  const first = growth.points[0]
  const last = growth.points[growth.points.length - 1]
  const gained = last.value - first.value
  if (last.value <= 0) return ""
  const span = daysApart(first.day, last.day)
  // The first day at which three quarters of the final figure had arrived.
  const most = growth.points.find((point) => point.value >= last.value * 0.75) ?? last
  const days = daysApart(first.day, most.day)
  if (gained <= 0) return "Level since the first snapshot."
  if (span >= 4 && days <= Math.max(1, Math.round(span * 0.25))) return days <= 1 ? "Most of it came on the first day." : `Most of it came in the first ${days} days.`
  const lately = growth.points.filter((point) => daysApart(point.day, last.day) <= Math.max(2, Math.round(span * 0.3)))
  const recent = last.value - (lately[0]?.value ?? last.value)
  if (span >= 4 && recent >= gained * 0.2) return "Still climbing."
  return `Grew over ${span} ${span === 1 ? "day" : "days"}.`
}

/** "2026-12-12" as "12 Dec". */
export function shortDay(day: string): string {
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const [, month, date] = day.slice(0, 10).split("-").map(Number)
  return `${date} ${MONTHS[month - 1] ?? ""}`.trim()
}
