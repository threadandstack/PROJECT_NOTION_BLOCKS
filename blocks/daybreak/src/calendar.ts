/**
 * The day's calendar, as the page reads it. The rows come from the "Daybreak
 * calendar" database, which the daybreakCalendarSync worker sync fills from
 * Google Calendar. Kept free of React and the SDK so it can be tested.
 */

import { clock, daysBetween, isoDay } from "./day.ts"

export type EventRow = { id: string; propertiesByKey: Record<string, string | boolean | null | undefined> }

export type CalEvent<R extends EventRow = EventRow> = {
  id: string
  title: string
  allDay: boolean
  /** Milliseconds. For an all-day event, the start of its first day and the end of its last, on the reader's clock. */
  start: number
  end: number
  location?: string
  link?: string
  call?: string
  row: R
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "")
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

function dayStart(day: string, plusDays = 0): number | undefined {
  const match = DAY.exec(day)
  if (!match) return undefined
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + plusDays).getTime()
}

/** Rows as events, earliest first. A row whose times can't be read is left out. */
export function toEvents<R extends EventRow>(rows: readonly R[]): CalEvent<R>[] {
  const events: CalEvent<R>[] = []
  for (const row of rows) {
    const p = row.propertiesByKey
    const starts = text(p.starts)
    const ends = text(p.ends) || starts
    const allDay = p.allDay === true || DAY.test(starts)
    const start = allDay ? dayStart(starts) : Date.parse(starts)
    const end = allDay ? dayStart(DAY.test(ends) ? ends : starts, 1) : Date.parse(ends)
    if (start === undefined || end === undefined || Number.isNaN(start) || Number.isNaN(end)) continue
    events.push({
      id: row.id,
      title: text(p.title) || "Busy",
      allDay,
      start,
      end: Math.max(end, start),
      location: text(p.location) || undefined,
      link: text(p.link) || undefined,
      call: text(p.call) || undefined,
      row,
    })
  }
  return events.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title))
}

export type Agenda<E extends CalEvent = CalEvent> = {
  /** "Today", or "Tomorrow" once nothing is left of today. Empty when there is nothing to show. */
  label: "" | "Today" | "Tomorrow"
  shown: E[]
  /** How many more there are that day than fit. */
  more: number
}

function onDay(event: CalEvent, day: Date): boolean {
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()
  const to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime()
  return event.start < to && event.end > from
}

/** Timed events first, in order, then the all-day ones: the page has room for few, and times matter most. */
const timedFirst = (a: CalEvent, b: CalEvent): number => Number(a.allDay) - Number(b.allDay) || a.start - b.start

/**
 * What is left of today: events still to come or under way. When today is
 * over, the first of tomorrow's are offered instead, so the evening page
 * says what the morning holds.
 */
export function planAgenda<E extends CalEvent>(events: readonly E[], now: Date, limit: number): Agenda<E> {
  const moment = now.getTime()
  const today = events.filter((event) => onDay(event, now) && event.end > moment).sort(timedFirst)
  if (today.length > 0) return { label: "Today", shown: today.slice(0, limit), more: Math.max(0, today.length - limit) }

  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const tomorrow = events.filter((event) => onDay(event, next)).sort(timedFirst)
  const few = Math.min(limit, 2)
  if (tomorrow.length > 0) return { label: "Tomorrow", shown: tomorrow.slice(0, few), more: Math.max(0, tomorrow.length - few) }
  return { label: "", shown: [], more: 0 }
}

export function isNow(event: CalEvent, now: Date): boolean {
  return !event.allDay && event.start <= now.getTime() && event.end > now.getTime()
}

/** The time beside an event: "14:00", or "All day". */
export function eventTime(event: CalEvent): string {
  return event.allDay ? "All day" : clock(new Date(event.start))
}

/** A short note for an event that is under way or close: "now, until 15:00", "in 20 min". */
export function eventNote(event: CalEvent, now: Date): string {
  if (event.allDay) return ""
  if (isNow(event, now)) return `now, until ${clock(new Date(event.end))}`
  const minutes = Math.round((event.start - now.getTime()) / 60000)
  if (minutes > 0 && minutes <= 60) return `in ${minutes} min`
  return ""
}

function dayWord(day: Date, now: Date): string {
  const days = daysBetween(isoDay(now), isoDay(day))
  if (days === 0) return "Today"
  if (days === 1) return "Tomorrow"
  if (days === -1) return "Yesterday"
  return day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })
}

/** The event's time in full, for the reader: "Today, 14:00 to 15:00", "Tomorrow, all day". */
export function eventWhen(event: CalEvent, now: Date): string {
  const first = new Date(event.start)
  // An all-day event ends at the midnight after its last day.
  const last = new Date(event.allDay ? event.end - 1 : event.end)
  const sameDay = isoDay(first) === isoDay(last)
  if (event.allDay) return sameDay ? `${dayWord(first, now)}, all day` : `${dayWord(first, now)} to ${dayWord(last, now)}`
  if (sameDay) return `${dayWord(first, now)}, ${clock(first)} to ${clock(last)}`
  return `${dayWord(first, now)} ${clock(first)} to ${dayWord(last, now)} ${clock(last)}`
}
