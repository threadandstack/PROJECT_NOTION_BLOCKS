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
