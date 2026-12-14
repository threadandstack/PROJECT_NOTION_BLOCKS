import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"
import {
  bandAt,
  dateNote,
  daysBetween,
  daySummary,
  firstName,
  greeting,
  outlook,
  planDay,
  readForecast,
  skyOf,
  toTasks,
} from "../blocks/daybreak/src/day.ts"

const blockDir = new URL("../blocks/daybreak/src/", import.meta.url)
const TODAY = "2026-12-08"
const row = (id, values) => ({ id, propertiesByKey: { progress: "Not started", schedule: "This week", ...values } })
const plan = (rows) => planDay(toTasks(rows), TODAY)
const titles = (tasks) => tasks.map((task) => task.title)

// ── Time of day ────────────────────────────────────────────────────────────

test("the photograph follows the sun, so a December evening starts mid-afternoon", () => {
  const december = { sunrise: 7 * 60 + 53, sunset: 15 * 60 + 52 }
  assert.equal(bandAt(6 * 60, december), "night")
  assert.equal(bandAt(8 * 60, december), "dawn")
  assert.equal(bandAt(10 * 60, december), "morning")
  assert.equal(bandAt(13 * 60, december), "afternoon")
  assert.equal(bandAt(15 * 60 + 30, december), "evening")
  assert.equal(bandAt(18 * 60, december), "night")

  const june = { sunrise: 4 * 60 + 43, sunset: 21 * 60 + 21 }
  assert.equal(bandAt(18 * 60, june), "afternoon")
  assert.equal(bandAt(21 * 60, june), "evening")
})

test("the greeting follows the clock, whatever the sun is doing", () => {
  assert.equal(greeting(3 * 60), "Still up")
  assert.equal(greeting(9 * 60), "Good morning")
  assert.equal(greeting(15 * 60 + 30), "Good afternoon")
  assert.equal(greeting(20 * 60), "Good evening")
  assert.equal(firstName("Brendan Rodgers"), "Brendan")
  assert.equal(firstName(null), "")
})

// ── Tasks ──────────────────────────────────────────────────────────────────

test("today holds what is due now and what he planned to start by now", () => {
  const day = plan([
    row("a", { title: "Planned for today", start: TODAY }),
    row("b", { title: "Due today", deadline: TODAY }),
    row("c", { title: "Overdue", deadline: "2026-12-05" }),
    row("d", { title: "Starts Thursday", start: "2026-12-10" }),
    row("e", { title: "No dates" }),
    row("f", { title: "Planned yesterday", start: "2026-12-07" }),
  ])
  // Deadlines first, oldest first; then planned starts, most recent plan first.
  assert.deepEqual(titles(day.today), ["Overdue", "Due today", "Planned for today", "Planned yesterday"])
  assert.deepEqual(titles(day.week), ["Starts Thursday", "No dates"])
})

test("Inbox items are only ever a number, and closed or blocked tasks never show", () => {
  const day = plan([
    row("a", { title: "Suggestion", schedule: "Inbox", deadline: TODAY }),
    row("b", { title: "Another", schedule: "Inbox" }),
    row("c", { title: "Finished", progress: "Done", start: TODAY }),
    row("d", { title: "Dropped", progress: "Cancelled", start: TODAY }),
    row("e", { title: "Completed by schedule", schedule: "Completed", start: TODAY }),
    row("f", { title: "Stuck", progress: "Blocked", start: TODAY }),
    row("g", { title: "Stuck too", schedule: "Blocked", start: TODAY }),
  ])
  assert.deepEqual(day.today, [])
  assert.deepEqual(day.week, [])
  assert.equal(day.inbox, 2)
})

test("a Later task stays out of the way until its hard deadline arrives", () => {
  const day = plan([
    row("a", { title: "Later, due today", schedule: "Later", deadline: TODAY }),
    row("b", { title: "Later, started", schedule: "Later", start: "2026-12-01" }),
    row("c", { title: "Later, due next month", schedule: "Later", deadline: "2027-01-10" }),
  ])
  assert.deepEqual(titles(day.today), ["Later, due today"])
  assert.deepEqual(day.week, [])
})

test("date notes say only what is worth saying", () => {
  const [task] = toTasks([row("a", { title: "x" })])
  const note = (values) => dateNote({ ...task, ...values }, TODAY)
  assert.deepEqual(note({ deadline: TODAY }), { text: "due today", urgent: true })
  assert.deepEqual(note({ deadline: "2026-12-07" }), { text: "due yesterday", urgent: true })
  assert.deepEqual(note({ deadline: "2026-12-04" }), { text: "due 4 days ago", urgent: true })
  assert.deepEqual(note({ deadline: "2026-12-09" }), { text: "due tomorrow", urgent: false })
  assert.deepEqual(note({ deadline: "2026-12-11" }), { text: "due Friday", urgent: false })
  assert.deepEqual(note({ deadline: "2027-01-10" }), { text: "due 10 Jan", urgent: false })
  assert.deepEqual(note({ start: "2026-12-10" }), { text: "Thursday", urgent: false })
  // A start date that has arrived needs no note: the task is already under Today.
  assert.equal(note({ start: TODAY }), undefined)
  assert.equal(note({}), undefined)
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1)
})

test("an empty day is said kindly, and a loading one says nothing", () => {
  assert.equal(daySummary({ today: [], week: [], inbox: 0 }, true), "")
  assert.equal(daySummary({ today: [], week: [], inbox: 3 }, false), "Nothing on the list. The day is yours.")
  assert.equal(daySummary(plan([row("a", { title: "x" })]), false), "Nothing pinned to today.")
  assert.equal(daySummary(plan([row("a", { title: "x", start: TODAY })]), false), "")
})

// ── Weather ────────────────────────────────────────────────────────────────

test("weather codes gather into the few skies the page draws", () => {
  assert.equal(skyOf(0), "clear")
  assert.equal(skyOf(2), "partly")
  assert.equal(skyOf(3), "cloud")
  assert.equal(skyOf(45), "fog")
  assert.equal(skyOf(53), "drizzle")
  assert.equal(skyOf(63), "rain")
  assert.equal(skyOf(81), "rain")
  assert.equal(skyOf(73), "snow")
  assert.equal(skyOf(95), "storm")
})

test("the outlook is the one thing you'd want to know before going out", () => {
  const hours = (chances, from = 14) => chances.map((rainChance, index) => ({ hour: from + index, rainChance }))
  assert.equal(outlook("cloud", hours([10, 20, 15])), "Dry for the rest of the day")
  assert.equal(outlook("cloud", hours([10, 60, 80])), "Rain likely from 3pm")
  assert.equal(outlook("rain", hours([90, 70, 20])), "Easing around 4pm")
  assert.equal(outlook("rain", hours([90, 70, 60])), "Wet for the rest of the day")
  assert.equal(outlook("clear", []), "")
})

test("an Open-Meteo answer is read into the page's weather", () => {
  const body = {
    current: { temperature_2m: 7.4, apparent_temperature: 4.6, weather_code: 3, is_day: 0 },
    daily: {
      temperature_2m_max: [9.1],
      temperature_2m_min: [3.8],
      sunrise: ["2026-12-08T07:53"],
      sunset: ["2026-12-08T15:52"],
    },
    hourly: {
      time: ["2026-12-08T16:00", "2026-12-08T17:00", "2026-12-08T18:00", "2026-12-09T00:00"],
      precipitation_probability: [5, 40, 70, 90],
    },
  }
  const weather = readForecast(body, new Date(2026, 11, 8, 16, 30))
  assert.equal(weather.temperature, 7)
  assert.equal(weather.feelsLike, 5)
  assert.equal(weather.high, 9)
  assert.equal(weather.low, 4)
  assert.equal(weather.sky, "cloud")
  assert.equal(weather.isDay, false)
  assert.deepEqual(weather.sun, { sunrise: 473, sunset: 952 })
  // Only today's hours still to come.
  assert.deepEqual(weather.hours, [
    { hour: 17, rainChance: 40 },
    { hour: 18, rainChance: 70 },
  ])
  assert.equal(readForecast({}, new Date()), undefined)
})

// ── The bundle ─────────────────────────────────────────────────────────────

test("every photograph the page names is bundled, and nothing loads from another site", async () => {
  const source = await readFile(new URL("photos.ts", blockDir), "utf8")
  const named = [...source.matchAll(/import\("\.\/photos\/(\d+)\.webp"\)/g)].map((match) => `${match[1]}.webp`)
  const bundled = await readdir(new URL("photos/", blockDir))
  assert.ok(named.length >= 10)
  assert.deepEqual([...named].sort(), [...bundled].sort())

  const css = await readFile(new URL("index.css", blockDir), "utf8")
  assert.doesNotMatch(css, /url\(\s*["']?https?:/)
})

test("the weather origin in the page matches the grant the worker declares", async () => {
  const weather = await readFile(new URL("weather.ts", blockDir), "utf8")
  const origin = weather.match(/WEATHER_ORIGIN = "([^"]+)"/)[1]
  const worker = await readFile(new URL("../../../src/index.ts", blockDir), "utf8")
  assert.ok(worker.includes(`{ action: "network.fetch", resource: "${origin}" }`))
})

// ── Menus ──────────────────────────────────────────────────────────────────

test("every menu reads a data source the worker declares, by keys it declares", async () => {
  const { menus } = await import("../blocks/daybreak/src/menus.ts")
  const worker = await readFile(new URL("../src/index.ts", import.meta.url), "utf8")
  const daybreak = worker.slice(worker.indexOf('customBlock("daybreak"'))
  for (const menu of menus(2026)) {
    assert.match(daybreak, new RegExp(`resource: "data_source:${menu.source}"`), `${menu.source} has a read grant`)
    const start = daybreak.indexOf(`    ${menu.source}: {`)
    assert.notEqual(start, -1, `${menu.source} is declared`)
    const declared = daybreak.slice(start, daybreak.indexOf("\n    },", start))
    for (const sort of menu.sorts) assert.match(declared, new RegExp(`\\b${sort.key}: \\{`), `${menu.source} declares ${sort.key}`)
  }
})

test("menu dates are short, and say the year only when it isn't this one", async () => {
  const { shortDate } = await import("../blocks/daybreak/src/menus.ts")
  assert.equal(shortDate("2026-12-08", 2026), "8 Dec")
  assert.equal(shortDate("2025-11-20", 2026), "20 Nov 2025")
  assert.equal(shortDate(undefined, 2026), "")
})

test("the Projects and Tasks menus leave out finished and cancelled work", async () => {
  const { menus } = await import("../blocks/daybreak/src/menus.ts")
  const byKey = Object.fromEntries(menus(2026).map((menu) => [menu.source, menu]))
  assert.equal(byKey.projects.keep({ progress: "Cancelled" }), false)
  assert.equal(byKey.projects.keep({ progress: "In progress" }), true)
  assert.equal(byKey.tasks.keep({ progress: "Done" }), false)
  assert.equal(byKey.links.external, true)
})

// ── The Unsplash pool ──────────────────────────────────────────────────────

const unsplash = (over = {}) => ({
  id: "abc",
  width: 6000,
  height: 4000,
  color: "#26598c",
  alt_description: "a lake under a mountain",
  urls: { raw: "https://images.unsplash.com/photo-1?ixid=x", regular: "https://images.unsplash.com/photo-1?ixid=x&w=1080" },
  user: { name: "Ada Lovelace", links: { html: "https://unsplash.com/@ada" } },
  ...over,
})

test("the sync keeps only free, wide, full-size photographs it hasn't had before", async () => {
  const { pickNew, usable, PER_BAND } = await import("../src/daybreak-photos.ts")
  assert.equal(usable(unsplash()), true)
  assert.equal(usable(unsplash({ premium: true })), false, "paid photos carry a watermark")
  assert.equal(usable(unsplash({ width: 2000, height: 1300 })), false, "too small for a full window")
  assert.equal(usable(unsplash({ width: 4000, height: 5000 })), false, "portrait")
  assert.equal(usable(unsplash({ urls: { raw: "https://plus.unsplash.com/x" } })), false)
  assert.equal(usable(unsplash({ alt_description: "People relax and play on the beach" })), false, "people break the calm")
  assert.equal(usable(unsplash({ alt_description: "grayscale photo of trees" })), false)
  const many = Array.from({ length: 12 }, (_, index) => unsplash({ id: `p${index}` }))
  const rows = pickNew(many, "Dawn", new Set(["p0", "p1"]))
  assert.equal(rows.length, PER_BAND)
  assert.equal(rows[0].id, "p2")
  assert.equal(rows[0].name, "A lake under a mountain")
  assert.match(rows[0].profile, /^https:\/\/unsplash\.com\/@ada\?utm_source=daybreak&utm_medium=referral$/)
})

test("each day asks Unsplash for one search per part of the day, and moves on over time", async () => {
  const { searchesFor, searchUrl, BANDS } = await import("../src/daybreak-photos.ts")
  const first = searchesFor(0)
  assert.deepEqual(first.map((search) => search.band).sort(), [...BANDS].sort())
  assert.equal(first[0].band, "Night", "the first run starts with night")
  assert.ok(first.every((search) => search.page === 1), "the first run asks for the best matches")
  const dawn = (run) => searchesFor(run).find((search) => search.band === "Dawn")
  assert.notEqual(dawn(1).query, dawn(0).query)
  assert.equal(dawn(4).query, dawn(0).query)
  assert.equal(dawn(4).page, 2, "a phrase that comes round again moves to the next page")
  assert.match(searchUrl(first[0]), /orientation=landscape/)
})

test("a pool row becomes a photograph, unless it is hidden or not an Unsplash image", async () => {
  const { poolPhoto, inkFor } = await import("../blocks/daybreak/src/photos.ts")
  const values = { title: "A lake", image: "https://images.unsplash.com/photo-1?ixid=x", author: "Ada Lovelace", profile: "https://unsplash.com/@ada", colour: "#26598c", hide: false }
  const photo = poolPhoto("row-1", values)
  assert.equal(photo.author, "Ada Lovelace")
  assert.match((await photo.load()).default, /ixid=x&w=2400/)
  assert.equal(poolPhoto("row-1", { ...values, hide: true }), undefined)
  assert.equal(poolPhoto("row-1", { ...values, image: "https://example.com/a.jpg" }), undefined)
  assert.equal(inkFor("#808080"), "#f5ede3", "a grey photograph takes the brand off-white")
  assert.match(inkFor("#26598c"), /^hsl\(21\d /, "a blue photograph takes a blue tint")
})

// ── Status steps ───────────────────────────────────────────────────────────

test("a task's circle steps through its statuses and comes back round from Done", async () => {
  const { nextStep, stepOf, PROGRESS_STEPS } = await import("../blocks/daybreak/src/day.ts")
  assert.deepEqual([...PROGRESS_STEPS], ["Not started", "Planning", "In progress", "Done"])
  assert.equal(nextStep("Not started"), "Planning")
  assert.equal(nextStep("Planning"), "In progress")
  assert.equal(nextStep("In progress"), "Done")
  assert.equal(nextStep("Done"), "Not started")
  // Something the page doesn't know counts as not started.
  assert.equal(stepOf("Blocked"), "Not started")
  assert.equal(stepOf(""), "Not started")
  // A database without Planning skips it.
  assert.equal(nextStep("Not started", ["Not started", "In progress", "Done"]), "In progress")
})

test("a taller window shows more lines, and events never squeeze the tasks below three", async () => {
  const { linesFor, taskLimit } = await import("../blocks/daybreak/src/day.ts")
  assert.equal(linesFor(640), 7)
  assert.equal(linesFor(900), 13)
  assert.equal(linesFor(2000), 13)
  assert.equal(linesFor(300), 6)
  assert.equal(taskLimit(10, 0), 10)
  assert.equal(taskLimit(10, 4), 5)
  assert.equal(taskLimit(6, 4), 3)
})

// ── Calendar ───────────────────────────────────────────────────────────────

const eventRow = (id, values) => ({ id, propertiesByKey: { title: id, allDay: false, ...values } })
const local = (h, m = 0, day = 9) => new Date(2026, 11, day, h, m)
const span = (id, from, to, more = {}) => eventRow(id, { starts: from.toISOString(), ends: to.toISOString(), ...more })

test("the calendar shows what is left of today, timed events first", async () => {
  const { planAgenda, toEvents, isNow, eventTime, eventNote } = await import("../blocks/daybreak/src/calendar.ts")
  const events = toEvents([
    span("standup", local(9), local(9, 30)),
    span("review", local(13, 30), local(15)),
    span("supper", local(19), local(21)),
    eventRow("workshop", { starts: "2026-12-09", ends: "2026-12-09", allDay: true }),
    span("tomorrow call", local(10, 0, 10), local(11, 0, 10)),
    eventRow("unreadable", { starts: "soon", ends: "later" }),
  ])
  assert.equal(events.length, 5, "a row whose times can't be read is left out")

  const now = local(14)
  const agenda = planAgenda(events, now, 4)
  assert.equal(agenda.label, "Today")
  assert.deepEqual(agenda.shown.map((event) => event.title), ["review", "supper", "workshop"])
  assert.equal(isNow(agenda.shown[0], now), true)
  assert.equal(eventNote(agenda.shown[0], now), "now, until 15:00")
  assert.equal(eventTime(agenda.shown[1]), "19:00")
  assert.equal(eventTime(agenda.shown[2]), "All day")
  assert.equal(eventNote(agenda.shown[1], local(18, 40)), "in 20 min")

  const tight = planAgenda(events, now, 2)
  assert.deepEqual(tight.shown.map((event) => event.title), ["review", "supper"])
  assert.equal(tight.more, 1)
})

test("once today is over the calendar offers the start of tomorrow, and says nothing when there is nothing", async () => {
  const { planAgenda, toEvents, eventWhen } = await import("../blocks/daybreak/src/calendar.ts")
  const events = toEvents([span("standup", local(9), local(9, 30)), span("tomorrow call", local(10, 0, 10), local(11, 0, 10))])
  const evening = planAgenda(events, local(22), 4)
  assert.equal(evening.label, "Tomorrow")
  assert.deepEqual(evening.shown.map((event) => event.title), ["tomorrow call"])
  assert.equal(eventWhen(evening.shown[0], local(22)), "Tomorrow, 10:00 to 11:00")
  assert.deepEqual(planAgenda([], local(22), 4), { label: "", shown: [], more: 0 })

  const [days] = toEvents([eventRow("away", { starts: "2026-12-09", ends: "2026-12-10", allDay: true })])
  assert.equal(eventWhen(days, local(8)), "Today to Tomorrow")
})

test("the calendar sync keeps real events only, and nothing about guests", async () => {
  const { toEventRow, toEventRows, eventsUrl } = await import("../src/daybreak-calendar.ts")
  const timed = toEventRow({
    id: "a1",
    summary: " Client catch-up ",
    start: { dateTime: "2026-12-09T14:00:00+01:00" },
    end: { dateTime: "2026-12-09T15:00:00+01:00" },
    hangoutLink: "https://meet.example/abc",
    htmlLink: "https://calendar.example/a1",
    attendees: [{ self: true, responseStatus: "accepted" }, { responseStatus: "needsAction" }],
  })
  assert.deepEqual(timed, {
    id: "a1",
    name: "Client catch-up",
    location: "",
    link: "https://calendar.example/a1",
    call: "https://meet.example/abc",
    allDay: false,
    starts: "2026-12-09T13:00:00.000Z",
    ends: "2026-12-09T14:00:00.000Z",
  })

  // Google's end day for an all-day event is the day after its last.
  const away = toEventRow({ id: "a2", summary: "Away", start: { date: "2026-12-09" }, end: { date: "2026-12-12" } })
  assert.equal(away.allDay, true)
  assert.equal(away.starts, "2026-12-09")
  assert.equal(away.ends, "2026-12-11")
  assert.equal(toEventRow({ id: "a3", start: { date: "2026-12-09" }, end: { date: "2026-12-10" } }).ends, "2026-12-09")
  assert.equal(toEventRow({ id: "a3", start: { date: "2026-12-09" }, end: { date: "2026-12-10" } }).name, "Busy")

  const base = { start: { dateTime: "2026-12-09T14:00:00Z" }, end: { dateTime: "2026-12-09T15:00:00Z" } }
  assert.equal(toEventRow({ ...base, id: "x", status: "cancelled" }), undefined)
  assert.equal(toEventRow({ ...base, id: "x", eventType: "workingLocation" }), undefined)
  assert.equal(toEventRow({ ...base, id: "x", attendees: [{ self: true, responseStatus: "declined" }] }), undefined)
  assert.equal(toEventRow({ ...base }), undefined, "an event with no id can't be kept")
  assert.equal(toEventRows([{ ...base, id: "x" }, { ...base, id: "x" }]).length, 1)

  const url = new URL(eventsUrl(new Date("2026-12-09T08:00:00Z")))
  assert.equal(url.origin + url.pathname, "https://www.googleapis.com/calendar/v3/calendars/primary/events")
  assert.equal(url.searchParams.get("singleEvents"), "true")
  assert.equal(url.searchParams.get("timeMin"), "2026-12-09T08:00:00.000Z")
  assert.equal(url.searchParams.get("timeMax"), "2026-12-13T08:00:00.000Z")
  assert.doesNotMatch(url.searchParams.get("fields"), /description|email|displayName/)
})

test("the page reads the calendar by keys the worker declares, and the sync fills the same columns", async () => {
  const worker = await readFile(new URL("../src/index.ts", import.meta.url), "utf8")
  const daybreak = worker.slice(worker.indexOf('customBlock("daybreak"'), worker.indexOf("// ─── Daybreak photos"))
  assert.match(daybreak, /resource: "data_source:events"/)
  const declared = daybreak.slice(daybreak.indexOf("    events: {"))
  const sync = worker.slice(worker.indexOf('worker.database("daybreakEvents"'))
  for (const [key, column] of [["title", "Name"], ["starts", "Starts"], ["ends", "Ends"], ["allDay", "All day"], ["location", "Location"], ["link", "Link"], ["call", "Call"]]) {
    assert.match(declared, new RegExp(`\\b${key}: \\{ name: "${column}"`), `the page declares ${key} as ${column}`)
    assert.match(sync, new RegExp(`"?${column}"?: Schema\\.`), `the sync's database has ${column}`)
  }
})

// ── The reader ─────────────────────────────────────────────────────────────

test("the reader says what is worth knowing about a task, an event and a menu row", async () => {
  const { taskFacts, eventFacts } = await import("../blocks/daybreak/src/facts.ts")
  const { toEvents } = await import("../blocks/daybreak/src/calendar.ts")
  const { menus } = await import("../blocks/daybreak/src/menus.ts")

  const [task] = toTasks([row("t", { title: "Send the proposal", deadline: "2026-12-08", start: "2026-12-07", area: "Client" })])
  assert.deepEqual(taskFacts(task, TODAY), [
    { label: "Deadline", value: "Tuesday 8 December, due today", urgent: true },
    { label: "Start", value: "Monday 7 December" },
    { label: "Schedule", value: "This week" },
    { label: "Area", value: "Client" },
  ])
  assert.deepEqual(taskFacts(toTasks([row("t", { title: "Loose", schedule: "" })])[0], TODAY), [])

  const [event] = toEvents([span("review", local(13, 30), local(15), { location: "The studio" })])
  assert.deepEqual(eventFacts(event, local(14)), [
    { label: "When", value: "Today, 13:30 to 15:00 (now, until 15:00)", urgent: true },
    { label: "Where", value: "The studio" },
  ])

  const byKind = Object.fromEntries(menus(2026).map((menu) => [menu.kind, menu]))
  assert.deepEqual(byKind.Project.facts({ progress: "In progress", deadline: "2027-01-14" }), [
    { label: "Progress", value: "In progress" },
    { label: "Deadline", value: "Thursday 14 January 2027" },
  ])
  assert.deepEqual(byKind.Meeting.facts({ date: null }), [], "an empty property is left out")
})

// ── The reader's editable fields ───────────────────────────────────────────

test("the reader offers a task's dates, schedule and area for changing, and saves each in its own shape", async () => {
  const { taskFields, fieldWrite, dateText } = await import("../blocks/daybreak/src/fields.ts")
  const options = {
    schedule: [
      { id: "s-inbox", name: "Inbox" },
      { id: "s-week", name: "This week" },
      { id: "s-done", name: "Completed" },
    ],
    area: [{ id: "a-client", name: "Client" }],
  }
  const [task] = toTasks([row("t", { title: "Send the proposal", deadline: "2026-12-08", area: "Client" })])
  const [deadline, start, schedule, area] = taskFields(task, TODAY, options)

  assert.deepEqual(
    [deadline, start].map((field) => [field.label, field.value, field.note]),
    [
      ["Deadline", "2026-12-08", "due today"],
      ["Start", "", undefined],
    ],
    "an empty date is still listed, so one can be added"
  )
  assert.equal(deadline.urgent, true)
  assert.equal(dateText("2026-12-08", TODAY), "Tuesday 8 December")
  assert.equal(dateText("", TODAY), "")
  assert.deepEqual(
    schedule.options.map((option) => option.name),
    ["Inbox", "This week"],
    "a task is finished through its progress, never by scheduling it as completed"
  )
  assert.equal(area.value, "Client")

  assert.deepEqual(fieldWrite(start, "2026-12-14"), { start: { type: "date", date: { start: "2026-12-14" } } })
  assert.deepEqual(fieldWrite(deadline, null), { deadline: { type: "date", date: null } })
  assert.equal(fieldWrite(deadline, "next week"), undefined, "only a day is a date")
  assert.deepEqual(fieldWrite(schedule, "s-inbox"), { schedule: { type: "status", status: { id: "s-inbox" } } })
  assert.equal(fieldWrite(schedule, null), undefined, "a status can't be emptied")
  assert.equal(fieldWrite(schedule, "s-done"), undefined, "an option the reader doesn't offer isn't saved")
  assert.deepEqual(fieldWrite(area, "a-client"), { area: { type: "select", select: { id: "a-client" } } })
  assert.deepEqual(fieldWrite(area, null), { area: { type: "select", select: null } })
})

test("a task marked done and then moved back returns to the page", async () => {
  const { reopened } = await import("../blocks/daybreak/src/day.ts")
  const row = (id, progress) => ({ id, propertiesByKey: { progress } })
  // Moved back in Notion: it returns.
  assert.deepEqual(reopened(["a"], [row("a", "In progress")], new Map()), ["a"])
  // Still done, or gone from the list because it is finished: it stays away.
  assert.deepEqual(reopened(["a", "b"], [row("a", "Done")], new Map()), [])
  // Just ticked: Notion still says In progress, but Done is on its way.
  assert.deepEqual(reopened(["a"], [row("a", "In progress")], new Map([["a", "Done"]])), [])
})

test("dawn is short: half an hour after sunrise the morning photograph takes over", () => {
  const december = { sunrise: 7 * 60 + 53, sunset: 15 * 60 + 52 }
  assert.equal(bandAt(8 * 60 + 22, december), "dawn")
  assert.equal(bandAt(8 * 60 + 23, december), "morning")
})

test("a photograph too dark for the part of the day is left out, by the same rule on the pages and in the sync", async () => {
  const pool = await import("../blocks/daybreak/src/pool.ts")
  const sync = await import("../src/daybreak-photos.ts")
  // A deep forest, as "morning light forest" used to bring back: out by day, fine at night.
  assert.equal(pool.suits("#262626", "morning"), false)
  assert.equal(pool.suits("#262626", "Afternoon"), false)
  assert.equal(pool.suits("#262626", "night"), true)
  assert.equal(pool.suits("#262626", "dawn"), true, "first light may be dim")
  assert.equal(pool.suits("#0c0c0c", "dawn"), false, "but not black")
  assert.equal(pool.suits("#a6c0d9", "morning"), true)
  assert.equal(pool.suits("", "morning"), true, "an unknown colour is let through")
  assert.equal(pool.suits(undefined, "morning"), true)
  for (const band of sync.BANDS) assert.equal(sync.DARKEST[band], pool.DARKEST[band.toLowerCase()], band)
  assert.equal(sync.lightEnough({ color: "#262626" }, "Morning"), false)
  assert.equal(sync.lightEnough({ color: "#262626" }, "Night"), true)
  assert.equal(sync.lightEnough({ color: null }, "Morning"), true)
  const dark = Array.from({ length: 4 }, (_, index) => unsplash({ id: `d${index}`, color: "#262626" }))
  assert.equal(sync.pickNew(dark, "Morning", new Set()).length, 0)
  assert.equal(sync.pickNew(dark, "Night", new Set()).length, 4)
})

test("the second shade is shown only where the photograph is bright behind Daybreak's words", async () => {
  const { COLS, ROWS, contrastOn } = await import("../blocks/daybreak/src/shade.ts")
  const { evenPales, palesOf, paleVars } = await import("../blocks/daybreak/src/pales.ts")
  const flat = (value) => Array.from({ length: COLS * ROWS }, () => value)

  // A dark photograph is left alone; a white one gets all of it, everywhere.
  assert.deepEqual(palesOf(flat(0.01)), evenPales(0))
  assert.ok(Object.entries(palesOf(flat(1))).every(([place, share]) => place === "mid" || share > 0.95))

  // A bright sky darkens the top and leaves the tasks, the time and the foot as they are.
  const sky = flat(0.01).map((value, at) => (at < COLS ? 0.9 : value))
  const pales = palesOf(sky)
  assert.ok(pales.top > 0.8)
  assert.equal(pales.left, 0)
  assert.equal(pales.right, 0)
  assert.equal(pales.foot, 0)
  assert.ok(pales.all > 0.8, "on a phone the one column runs under the sky too")

  // Bright snow on the left only: the tasks' side is darkened, the time's side is not.
  const snow = flat(0.01).map((value, at) => (at % COLS < 2 && at >= COLS && at < COLS * 3 ? 0.8 : value))
  assert.ok(palesOf(snow).left > 0.7)
  assert.equal(palesOf(snow).right, 0)
  assert.equal(palesOf(snow).top, 0)
  assert.equal(palesOf(snow).foot, 0)

  // A bright middle with dark sides, where nothing is written, darkens nothing: no lamp with a dark ring.
  const lamp = flat(0.02).map((value, at) => ((at % COLS === 2 || at % COLS === 3) && at >= COLS && at < COLS * (ROWS - 1) ? 0.9 : value))
  const lit = palesOf(lamp)
  assert.equal(lit.left, 0)
  assert.equal(lit.right, 0)
  assert.equal(lit.mid, 0)
  // And when the sides are darkened, the middle follows most of the way.
  assert.ok(palesOf(flat(1)).mid > 0.8 && palesOf(flat(1)).mid < 0.9)

  // On pure white, the two shades together carry the softer ink to 4.5 to 1 beside the tasks.
  const together = 1 - (1 - 0.1) * (1 - 0.64)
  assert.ok(contrastOn(1, together, 0.84) >= 4.5)

  assert.deepEqual(Object.keys(paleVars(pales)).sort(), ["--pale-all", "--pale-foot", "--pale-left", "--pale-mid", "--pale-right", "--pale-top"])
})

test("on a very wide window the words keep to a stage, and the shade and the photograph follow", async () => {
  const { COLS, ROWS } = await import("../blocks/daybreak/src/shade.ts")
  const { palesOf, stageShare, STAGE } = await import("../blocks/daybreak/src/pales.ts")
  const { sized, photoWidth } = await import("../blocks/daybreak/src/photos.ts")
  const css = await readFile(new URL("index.css", blockDir), "utf8")

  // The stage is one figure, in the styles and in the sum that reads the photograph.
  assert.match(css, new RegExp(`--stage: ${STAGE}px`))
  assert.equal(stageShare(1100), 1)
  assert.equal(stageShare(1320), 1)
  assert.equal(stageShare(2640), 0.5)

  // Bright at the far left edge only. On an ordinary window that is behind the tasks; at 5120 across nothing is written there.
  const edge = Array.from({ length: COLS * ROWS }, (_, at) => (at % COLS === 0 && at >= COLS && at < COLS * 3 ? 0.9 : 0.01))
  assert.ok(palesOf(edge).left > 0.7)
  assert.equal(palesOf(edge, 0.5).left, 0)

  // The photograph is asked for wider when the window is, and never narrower than before.
  assert.equal(photoWidth(), 2400)
  assert.match(sized("https://example.com/p?ixid=x", 5120), /w=5120&q=72/)
})
