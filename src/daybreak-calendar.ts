/**
 * What the Daybreak calendar sync asks Google Calendar for, and what it keeps.
 * Kept free of the Workers SDK so it can be tested; src/index.ts does the
 * fetching and the writing.
 *
 * Only what the page shows is kept: the event's name, when it is, where it is
 * and its links. Guests and descriptions never reach Notion.
 */

/** How far ahead the sync looks. The page shows today, and tomorrow once today is over. */
export const DAYS_AHEAD = 4
/** The zone Notion shows the events in. The page itself works from instants, so it follows the reader's clock. */
export const TIME_ZONE = "Europe/London"

export function eventsUrl(now: Date, pageToken?: string): string {
  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: new Date(now.getTime() + DAYS_AHEAD * 86400000).toISOString(),
    // Repeating events arrive as the separate occasions they are.
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
    fields: "nextPageToken,items(id,status,summary,eventType,start,end,location,htmlLink,hangoutLink,conferenceData/entryPoints,attendees(self,responseStatus))",
  })
  if (pageToken) params.set("pageToken", pageToken)
  return `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`
}

/** The parts of Google's event object the sync reads. */
export type GoogleEvent = {
  id?: string
  status?: string
  summary?: string
  eventType?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
  location?: string
  htmlLink?: string
  hangoutLink?: string
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] }
  attendees?: { self?: boolean; responseStatus?: string }[]
}

export type EventRow = {
  id: string
  name: string
  allDay: boolean
  /** An instant (ISO, UTC) for a timed event; a day (YYYY-MM-DD) for an all-day one. */
  starts: string
  /** As `starts`. For an all-day event this is its last day, not Google's day after. */
  ends: string
  location: string
  link: string
  call: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
}

function instant(value: string | undefined): string | undefined {
  if (!value) return undefined
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

/**
 * An event worth a line on the page, or nothing. Left out: cancelled events,
 * invitations Brendan has declined, and Google's "working location" markers,
 * which are not events at all.
 */
export function toEventRow(event: GoogleEvent): EventRow | undefined {
  if (!event.id || event.status === "cancelled") return undefined
  if (event.eventType === "workingLocation") return undefined
  if (event.attendees?.some((guest) => guest.self && guest.responseStatus === "declined")) return undefined

  const video = event.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === "video")?.uri
  const rest = {
    id: event.id,
    name: (event.summary ?? "").trim() || "Busy",
    location: (event.location ?? "").trim(),
    link: event.htmlLink ?? "",
    call: event.hangoutLink ?? video ?? "",
  }

  const startDay = event.start?.date
  const endDay = event.end?.date
  if (startDay && DAY.test(startDay)) {
    // Google's end day is the day after the last one.
    const last = endDay && DAY.test(endDay) && endDay > startDay ? dayBefore(endDay) : startDay
    return { ...rest, allDay: true, starts: startDay, ends: last }
  }

  const starts = instant(event.start?.dateTime)
  const ends = instant(event.end?.dateTime) ?? starts
  if (!starts || !ends) return undefined
  return { ...rest, allDay: false, starts, ends }
}

export function toEventRows(events: readonly GoogleEvent[]): EventRow[] {
  const rows: EventRow[] = []
  const seen = new Set<string>()
  for (const event of events) {
    const row = toEventRow(event)
    if (!row || seen.has(row.id)) continue
    seen.add(row.id)
    rows.push(row)
  }
  return rows
}
