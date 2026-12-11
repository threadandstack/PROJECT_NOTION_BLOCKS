/**
 * The page's thinking, kept free of React and the SDK so it can be tested:
 * what part of the day it is, how to greet, and which tasks belong to today.
 */

// ── Time of day ──────────────────────────────────────────────────────────────

export type Band = "dawn" | "morning" | "afternoon" | "evening" | "night"

/** Minutes since midnight for sunrise and sunset, when the weather has told us. */
export type Sun = { sunrise: number; sunset: number }

/** Roughly London at the equinox; used until the day's real sunrise and sunset arrive. */
export const DEFAULT_SUN: Sun = { sunrise: 6 * 60 + 30, sunset: 18 * 60 + 30 }

export function minutesOf(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

/**
 * The part of the day, following the sun rather than the clock: in December
 * the evening photograph arrives before four, in June not until eight.
 */
export function bandAt(minutes: number, sun: Sun = DEFAULT_SUN): Band {
  const { sunrise, sunset } = sun
  if (minutes < sunrise - 45) return "night"
  if (minutes < sunrise + 75) return "dawn"
  if (minutes < Math.min(12 * 60, sunset - 60)) return "morning"
  if (minutes < sunset - 60) return "afternoon"
  if (minutes < sunset + 90) return "evening"
  return "night"
}

/** The greeting follows the clock, not the sun: nobody says good evening at half three. */
export function greeting(minutes: number): string {
  if (minutes < 5 * 60) return "Still up"
  if (minutes < 12 * 60) return "Good morning"
  if (minutes < 18 * 60) return "Good afternoon"
  return "Good evening"
}

export function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? ""
}

/** "Tuesday 8 December" */
export function longDate(date: Date): string {
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long" })
  const month = date.toLocaleDateString("en-GB", { month: "long" })
  return `${weekday} ${date.getDate()} ${month}`
}

/** "2026-12-18" as "Friday 18 December", with the year when it isn't this one. Empty when there is no date. */
export function fullDate(day: string | undefined, thisYear: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? "")
  if (!match) return ""
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const text = longDate(date)
  return date.getFullYear() === thisYear ? text : `${text} ${date.getFullYear()}`
}

/** "17:04" */
export function clock(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
}

/** Local calendar day as YYYY-MM-DD, the form Notion dates arrive in. */
export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0)
  return Math.round((new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() - start.getTime()) / 86400000)
}

/** Whole days from one YYYY-MM-DD to another; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number)
  const [ty, tm, td] = to.split("-").map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000)
}

// ── Tasks ────────────────────────────────────────────────────────────────────

/** The option names the Tasks database uses. Anything not listed here is treated as open. */
export const CLOSED_PROGRESS = ["Done", "Cancelled"]
export const BLOCKED = "Blocked"
export const SCHEDULE_DONE = "Completed"
export const SCHEDULE_THIS_WEEK = "This week"
export const SCHEDULE_INBOX = "Inbox"
/** What ticking a task sets Progress to; the database's own automation moves Schedule Status. */
export const PROGRESS_DONE = "Done"

/**
 * The statuses a task's circle steps through, one click each. Blocked and
 * Cancelled aren't steps: they take a task off the page, so they stay a
 * deliberate choice made in Notion.
 */
export const PROGRESS_STEPS = ["Not started", "Planning", "In progress", "Done"] as const
export type Step = (typeof PROGRESS_STEPS)[number]

/** The step a Progress value sits at. Anything unfamiliar counts as not started. */
export function stepOf(progress: string): Step {
  return (PROGRESS_STEPS as readonly string[]).includes(progress) ? (progress as Step) : "Not started"
}

/**
 * The step a click moves to. Only steps the database actually has are used,
 * and a click on Done goes back round to the start, so an overshoot can be undone.
 */
export function nextStep(progress: string, available: readonly string[] = PROGRESS_STEPS): Step {
  const steps = PROGRESS_STEPS.filter((step) => available.includes(step))
  if (steps.length === 0) return stepOf(progress)
  const at = steps.indexOf(stepOf(progress))
  return steps[(at + 1) % steps.length]
}

/**
 * Tasks the page took away as finished that are open again: marked Done, then
 * moved back, here or in Notion. A task still on its way to Done stays away.
 */
export function reopened(
  away: Iterable<string>,
  rows: readonly { id: string; propertiesByKey: Record<string, unknown> }[],
  pending: ReadonlyMap<string, string>
): string[] {
  const progress = new Map(rows.map((row) => [row.id, String(row.propertiesByKey.progress ?? "")]))
  return [...away].filter((id) => {
    const now = progress.get(id)
    return now !== undefined && !CLOSED_PROGRESS.includes(now) && pending.get(id) !== PROGRESS_DONE
  })
}

export type TaskRow = { id: string; propertiesByKey: Record<string, string | boolean | null | undefined> }

export type Task<R extends TaskRow = TaskRow> = {
  id: string
  title: string
  progress: string
  schedule: string
  start?: string
  deadline?: string
  area?: string
  row: R
}

const text = (value: unknown): string => (typeof value === "string" ? value : "")

export function toTasks<R extends TaskRow>(rows: readonly R[]): Task<R>[] {
  return rows.map((row) => {
    const p = row.propertiesByKey
    return {
      id: row.id,
      title: text(p.title).trim() || "Untitled",
      progress: text(p.progress),
      schedule: text(p.schedule),
      start: text(p.start) || undefined,
      deadline: text(p.deadline) || undefined,
      area: text(p.area) || undefined,
      row,
    }
  })
}

export function isOpen(task: Task): boolean {
  return !CLOSED_PROGRESS.includes(task.progress) && task.schedule !== SCHEDULE_DONE
}

export function isBlocked(task: Task): boolean {
  return task.progress === BLOCKED || task.schedule === BLOCKED
}

export type Day<T extends Task = Task> = {
  /** Tasks whose day is today or already past: a start date reached, or a deadline here or missed. */
  today: T[]
  /** The rest of the short working list, in the order the This week view shows them. */
  week: T[]
  /** How many suggestions are waiting to be accepted or binned. */
  inbox: number
}

const byDates = (a: Task, b: Task): number =>
  (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") ||
  (a.start ?? "9999").localeCompare(b.start ?? "9999") ||
  a.title.localeCompare(b.title)

/**
 * Sort the open tasks into the day. Only accepted work counts: Inbox items are
 * suggestions until Brendan triages them, so they're a number, never a task on
 * the page. Later items stay out unless a hard deadline lands today. Blocked
 * tasks are left out, as the This week view leaves them out.
 */
export function planDay<T extends Task>(tasks: readonly T[], today: string): Day<T> {
  const open = tasks.filter((task) => isOpen(task) && !isBlocked(task))
  const accepted = open.filter((task) => task.schedule !== SCHEDULE_INBOX)

  const dueNow = (task: Task): boolean => task.deadline !== undefined && task.deadline <= today
  const startedNow = (task: Task): boolean =>
    task.schedule === SCHEDULE_THIS_WEEK && task.start !== undefined && task.start <= today

  const todayTasks = accepted.filter((task) => dueNow(task) || startedNow(task))
  // Deadlines first, oldest first; then the tasks he planned to pick up, most recent plan first.
  todayTasks.sort((a, b) => {
    const aDue = dueNow(a)
    const bDue = dueNow(b)
    if (aDue !== bDue) return aDue ? -1 : 1
    if (aDue) return byDates(a, b)
    return (b.start ?? "").localeCompare(a.start ?? "") || byDates(a, b)
  })

  const inToday = new Set(todayTasks.map((task) => task.id))
  const week = accepted.filter((task) => task.schedule === SCHEDULE_THIS_WEEK && !inToday.has(task.id)).sort(byDates)

  return { today: todayTasks, week, inbox: open.filter((task) => task.schedule === SCHEDULE_INBOX).length }
}

/**
 * How many lines of events and tasks the left of the page has room for, from
 * the height of the window. A tall window shows more; a short one still shows a few.
 */
export function linesFor(height: number): number {
  return Math.max(6, Math.min(13, Math.floor((height - 380) / 36)))
}

/** Share the lines out: events take what they need, tasks get the rest and never fewer than three. */
export function taskLimit(lines: number, eventLines: number): number {
  return Math.max(3, lines - eventLines - (eventLines > 0 ? 1 : 0))
}

/** A short, human note about a task's dates, or nothing when there is nothing worth saying. */
export function dateNote(task: Task, today: string): { text: string; urgent: boolean } | undefined {
  if (task.deadline) {
    const days = daysBetween(today, task.deadline)
    if (days < -1) return { text: `due ${-days} days ago`, urgent: true }
    if (days === -1) return { text: "due yesterday", urgent: true }
    if (days === 0) return { text: "due today", urgent: true }
    if (days === 1) return { text: "due tomorrow", urgent: false }
    if (days < 7) return { text: `due ${weekdayOf(task.deadline)}`, urgent: false }
    return { text: `due ${shortDate(task.deadline)}`, urgent: false }
  }
  if (task.start) {
    const days = daysBetween(today, task.start)
    if (days === 1) return { text: "tomorrow", urgent: false }
    if (days > 1 && days < 7) return { text: weekdayOf(task.start), urgent: false }
    if (days >= 7) return { text: shortDate(task.start), urgent: false }
  }
  return undefined
}

function dateOf(day: string): Date {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(y, m - 1, d)
}

function weekdayOf(day: string): string {
  return dateOf(day).toLocaleDateString("en-GB", { weekday: "long" })
}

function shortDate(day: string): string {
  const date = dateOf(day)
  return `${date.getDate()} ${date.toLocaleDateString("en-GB", { month: "short" })}`
}

/** The line under the greeting when the tasks have something to say for themselves. */
export function daySummary(day: Day, isLoading: boolean): string {
  if (isLoading) return ""
  if (day.today.length === 0 && day.week.length === 0) return "Nothing on the list. The day is yours."
  if (day.today.length === 0) return "Nothing pinned to today."
  return ""
}

// ── Weather ──────────────────────────────────────────────────────────────────

export type Sky = "clear" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "snow" | "storm"

/** WMO weather codes, as Open-Meteo reports them, gathered into the few skies the page draws. */
export function skyOf(code: number): Sky {
  if (code === 0 || code === 1) return "clear"
  if (code === 2) return "partly"
  if (code === 3) return "cloud"
  if (code === 45 || code === 48) return "fog"
  if (code >= 51 && code <= 57) return "drizzle"
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain"
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow"
  if (code >= 95) return "storm"
  return "cloud"
}

const SKY_WORDS: Record<Sky, string> = {
  clear: "Clear",
  partly: "Bright spells",
  cloud: "Overcast",
  fog: "Foggy",
  drizzle: "Drizzle",
  rain: "Rain",
  snow: "Snow",
  storm: "Thunder",
}

export function skyWord(sky: Sky): string {
  return SKY_WORDS[sky]
}

export type Hour = { hour: number; rainChance: number }

function hourWord(hour: number): string {
  if (hour === 0) return "midnight"
  if (hour === 12) return "noon"
  return hour < 12 ? `${hour}am` : `${hour - 12}pm`
}

/**
 * One sentence about the rest of today, the thing you'd actually want to know
 * before leaving the house. `hours` are today's remaining hours, in order.
 */
export function outlook(sky: Sky, hours: readonly Hour[]): string {
  const wetNow = sky === "rain" || sky === "drizzle" || sky === "storm"
  if (hours.length === 0) return ""
  if (wetNow) {
    const dry = hours.find((entry) => entry.rainChance < 30)
    if (!dry) return "Wet for the rest of the day"
    return `Easing around ${hourWord(dry.hour)}`
  }
  const wet = hours.find((entry) => entry.rainChance >= 55)
  if (!wet) return "Dry for the rest of the day"
  return `Rain likely from ${hourWord(wet.hour)}`
}

export type Weather = {
  temperature: number
  feelsLike: number
  high: number
  low: number
  sky: Sky
  isDay: boolean
  sun: Sun
  /** Today's hours still to come, for the outlook line. */
  hours: Hour[]
  fetchedAt: number
}

function minutesIn(iso: string): number {
  const time = iso.split("T")[1] ?? "00:00"
  const [h, m] = time.split(":").map(Number)
  return h * 60 + m
}

/** Shape Open-Meteo's answer into what the page draws. Exported for the tests. */
export function readForecast(body: unknown, now: Date): Weather | undefined {
  const data = body as {
    current?: { temperature_2m?: number; apparent_temperature?: number; weather_code?: number; is_day?: number }
    daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[]; sunrise?: string[]; sunset?: string[] }
    hourly?: { time?: string[]; precipitation_probability?: (number | null)[] }
  }
  const current = data?.current
  const daily = data?.daily
  if (!current || typeof current.temperature_2m !== "number" || !daily?.sunrise?.[0] || !daily?.sunset?.[0]) return undefined

  // Hourly times come in the place's own timezone, so compare them as text with today's date there.
  const today = daily.sunrise[0].slice(0, 10)
  const thisHour = now.getHours()
  const hours: Hour[] = []
  const times = data.hourly?.time ?? []
  times.forEach((time, index) => {
    if (!time.startsWith(today)) return
    const hour = Number(time.slice(11, 13))
    if (hour <= thisHour) return
    hours.push({ hour, rainChance: data.hourly?.precipitation_probability?.[index] ?? 0 })
  })

  return {
    temperature: Math.round(current.temperature_2m),
    feelsLike: Math.round(current.apparent_temperature ?? current.temperature_2m),
    high: Math.round(daily.temperature_2m_max?.[0] ?? current.temperature_2m),
    low: Math.round(daily.temperature_2m_min?.[0] ?? current.temperature_2m),
    sky: skyOf(current.weather_code ?? 3),
    isDay: current.is_day !== 0,
    sun: { sunrise: minutesIn(daily.sunrise[0]), sunset: minutesIn(daily.sunset[0]) },
    hours,
    fetchedAt: now.getTime(),
  }
}
