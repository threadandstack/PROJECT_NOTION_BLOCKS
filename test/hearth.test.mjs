import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { aroundNow, bookOf, byUrgency, comingUp, docsOfDeal, docsOfPerson, dueText, glanceOf, heardLately, gmailDraft, gmailThreads, inPlay, isOver, lastTouch, meetingsOfDeal, meetingsOfPerson, money, needsYou, nextMeeting, peopleList, planBoard, settled, stageMoves, tasksOfDeal, tasksOfPerson, toDocs, touchLink, withStages } from "../workers/hearth/blocks/hearth/src/crm.ts"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n")
const NOW = new Date("2026-12-14T12:00:00Z")
const ago = (days) => new Date(NOW.getTime() - days * 86400000).toISOString()

const deal = (id, stage, extra = {}) => ({ id, name: id, stage, closeBy: "", contacted: "", notes: "", people: [], companies: [], meetings: [], proposals: [], row: { id }, ...extra })
const person = (id, lifecycle, extra = {}) => ({ id, name: id, email: "", phone: "", job: "", lifecycle, kinds: [], linkedin: "", bio: "", companies: [], deals: [], row: { id }, ...extra })
const touch = (id, days, people, deals = []) => ({ id, title: id, at: ago(days), channel: "Email", kind: "Inbound", summary: "", link: "", people, deals })

const book = bookOf(
  [
    deal("warm", "Proposal", { value: 6000, chance: 0.5, people: ["ada"] }),
    deal("quiet", "Exploratory", { value: 2000, people: ["bram"] }),
    deal("late", "Diagnostic", { value: 4000, closeBy: ago(5).slice(0, 10), people: ["cleo"] }),
    deal("bare", "Follow-up"),
    deal("won", "Booked", { value: 9000 }),
    deal("gone", "Lost", { value: 1000 }),
    deal("odd", "A stage nobody listed"),
  ],
  [person("ada", "Qualified", { deals: ["warm"] }), person("bram", "New Lead", { deals: ["quiet"] }), person("cleo", "New Lead"), person("hal", "New Lead"), person("kit", "Unqualified"), person("lena", "Chatting")],
  [],
  [touch("t1", 2, ["ada"], ["warm"]), touch("t2", 30, ["bram"], ["quiet"]), touch("t3", 3, ["cleo"], ["late"])]
)

test("Hearth shares its selection and shade files with the other pages", () => {
  for (const file of ["pick.ts", "Picker.tsx", "pick.css", "shade.ts"]) {
    assert.equal(read(`workers/hearth/blocks/hearth/src/${file}`), read(`blocks/lightsmith/src/${file}`), file)
  }
})

test("Hearth's stylesheet closes every rule it opens, and nothing of its own is under 13px", () => {
  const css = read("workers/hearth/blocks/hearth/src/index.css").replace(/\/\*[\s\S]*?\*\//g, "")
  assert.equal(css.split("{").length, css.split("}").length)
  const own = css.slice(css.indexOf(".pipeline-worth"))
  for (const [, size] of own.matchAll(/font-size:\s*(\d+)px/g)) assert.ok(Number(size) >= 13, `${size}px`)
})

test("the worker asks for the databases it shows, writes only to deals, people and tasks, and never asks for the messages tracker", () => {
  const source = read("workers/hearth/src/index.ts")
  for (const key of ["deals", "contacts", "companies", "activity", "meetings", "tasks", "documents", "proposals"]) assert.match(source, new RegExp(`\\b${key}: \\{`))
  for (const [, action, resource] of source.matchAll(/action: "page\.(update|insert|archive)", resource: (\[[^\]]*\]|"[^"]*")/g)) {
    for (const [, key] of resource.matchAll(/data_source:(\w+)/g)) assert.ok(["deals", "contacts", "tasks", "photos"].includes(key), `${action} on ${key}`)
    assert.ok(action !== "archive" || !resource.includes("tasks"), "a task is never deleted from here")
  }
  assert.doesNotMatch(source, /kondo|worker\.webhook|NOTION_API_TOKEN/i)
  assert.doesNotMatch(source, /type: "(formula|rollup)"/, "a formula can't be read in the local preview")
})

test("the board shows open stages then Booked, and keeps a deal with an unknown stage in sight", () => {
  const open = planBoard(book.deals)
  assert.deepEqual(open.map((column) => column.label), ["A stage nobody listed", "New", "Identified", "Follow-up", "Exploratory", "Diagnostic", "Proposal", "Booked"])
  assert.deepEqual(open[0].deals.map((one) => one.id), ["odd"], "a stage of the database’s own keeps its name")
  assert.deepEqual(planBoard([{ ...book.deals[0], id: "blank", stage: "" }])[0].deals.map((one) => one.id), ["blank"], "no stage at all sits under New")
  assert.equal(open.at(-1).worth, 9000)
  const over = planBoard(book.deals, true)
  assert.ok(over.some((column) => column.deals.some((one) => one.id === "gone")))
  assert.ok(!over.some((column) => column.stage === "Booked"))
})

test("a moved deal shows in its new stage until Notion agrees", () => {
  const moved = { quiet: "Proposal" }
  assert.equal(withStages(book.deals, moved).find((one) => one.id === "quiet").stage, "Proposal")
  assert.deepEqual(settled(book.deals, moved), [])
  assert.deepEqual(settled(withStages(book.deals, moved), moved), ["quiet"])
  assert.ok(stageMoves("Exploratory").length > 0)
})

test("what waits on you: overdue, never contacted, or quiet for a fortnight", () => {
  const waiting = needsYou(book, NOW, 14)
  const why = Object.fromEntries(waiting.map((one) => [one.deal.id, one.why]))
  assert.ok(!("warm" in why) && !("won" in why) && !("gone" in why))
  assert.match(why.late, /^Due /)
  assert.equal(why.bare, "Nothing logged yet")
  assert.match(why.quiet, /^Last contact /)
  const order = byUrgency(book, book.deals.filter((one) => ["warm", "quiet", "late", "bare"].includes(one.id)), waiting).map((one) => one.id)
  assert.equal(order.at(-1), "warm", "what is in hand sits below what waits")
  assert.equal(order[0], "bare", "never contacted waits longest")
  const glance = glanceOf(book, NOW, 14)
  assert.equal(glance.open, 5, "an unknown stage counts as open")
  assert.equal(glance.worth, 12000)
  assert.equal(glance.waiting, waiting.length)
})

test("People shows who is in play, and anyone when asked or searched for", () => {
  assert.equal(inPlay(book, book.person.get("hal")), false)
  assert.equal(inPlay(book, book.person.get("kit")), false)
  assert.equal(inPlay(book, book.person.get("bram")), true, "a default lifecycle with a deal is in play")
  assert.equal(inPlay(book, book.person.get("cleo")), true, "something was said")
  assert.equal(inPlay(book, book.person.get("lena")), true, "a lifecycle a person chose")
  assert.deepEqual(peopleList(book, "", false).map((line) => line.person.id).sort(), ["ada", "bram", "cleo", "lena"])
  assert.equal(peopleList(book, "", true).length, 6)
  assert.deepEqual(peopleList(book, "hal", false).map((line) => line.person.id), ["hal"])
})

test("Last said leaves out what was never about a person or a deal", () => {
  const noisy = bookOf(book.deals, book.people, [], [{ ...book.touches[0], id: "alert", people: [], deals: [] }, { ...book.touches[0], id: "stranger", people: ["nobody"], deals: [] }, ...book.touches])
  assert.deepEqual(heardLately(noisy, 2).map((one) => one.id), ["t1", "t2"])
  const thread = bookOf(book.deals, book.people, [], [{ ...book.touches[0], id: "reply" }, ...book.touches])
  assert.deepEqual(heardLately(thread, 2).map((one) => one.id), ["reply", "t2"], "one line a person")
})

test("money is short, and Gmail links carry only the address", () => {
  assert.equal(money(4500), "£4,500")
  assert.equal(money(12000), "£12k")
  assert.equal(money(undefined), "")
  assert.equal(gmailDraft(""), "")
  assert.equal(gmailDraft("a+b@example.com"), "https://mail.google.com/mail/?view=cm&fs=1&to=a%2Bb%40example.com")
  assert.match(gmailThreads("a@example.com"), /^https:\/\/mail\.google\.com\/mail\/#search\/from%3Aa%40example\.com%20OR%20to%3Aa%40example\.com$/)
  assert.equal(touchLink({ link: "javascript:alert(1)" }), "")
  assert.equal(touchLink({ link: "https://mail.google.com/x" }), "https://mail.google.com/x")
})

test("the sample data is invented", () => {
  for (const file of ["contacts", "deals", "companies", "activity", "meetings", "tasks", "documents", "proposals"]) {
    const data = read(`workers/hearth/data/worker_${file}.json`)
    for (const [address] of data.matchAll(/[\w.+-]+@[\w.-]+/g)) assert.match(address, /@example\.com$/)
    for (const [url] of data.matchAll(/https?:\/\/[^"\s]+/g)) assert.match(url, /example|mail\.google\.com\/mail\/u\/0\/#inbox\/example|linkedin\.com\/in\/example-/)
  }
})

// ── The work around a deal ──

const day = (days) => ago(days).slice(0, 10)
const meeting = (id, days, people, deals = [], tasks = []) => ({ id, name: id, at: ago(days), status: "", people, deals, tasks, row: { id } })
const task = (id, progress, extra = {}) => ({ id, name: id, due: "", progress, done: isOver(progress), deals: [], meetings: [], documents: [], row: { id }, ...extra })
const doc = (id, extra = {}) => ({ id, name: id, kind: "", status: "", link: "", at: "", people: [], deals: [], tasks: [], row: { id }, ...extra })

const busy = bookOf(
  [...book.deals.filter((one) => one.id !== "quiet" && one.id !== "bare"), deal("quiet", "Exploratory", { value: 2000, people: ["bram"], meetings: ["named"], proposals: ["offer"] }), deal("bare", "Follow-up")],
  book.people,
  [],
  book.touches,
  {
    meetings: [meeting("soon", -3, ["bram"], ["quiet"]), meeting("sooner", -1, ["ada"], ["warm"]), meeting("held", 4, ["bram"], ["quiet"], ["from-meeting"]), meeting("named", 20, []), meeting("social", -2, ["hal"]), meeting("stray", -5, ["nobody"])].sort((one, other) => other.at.localeCompare(one.at)),
    tasks: [
      task("later", "Not started", { deals: ["quiet"], due: day(-9) }),
      task("overdue", "In progress", { deals: ["quiet"], due: day(2) }),
      task("finished", "Done", { deals: ["quiet"], documents: ["made"] }),
      task("undated", "Not started", { deals: ["quiet"] }),
      task("from-meeting", "Not started"),
      task("elsewhere", "Not started", { deals: ["warm"] }),
    ],
    docs: [doc("offer", { kind: "Proposal" }), doc("made"), doc("for-bram", { people: ["bram"] }), doc("other-deal", { people: ["bram"], deals: ["warm"] }), doc("unrelated", { people: ["kit"] })],
  }
)

test("a deal shows its meetings from either side of the link, and its tasks soonest first with what is done last", () => {
  const quiet = busy.deal.get("quiet")
  assert.deepEqual(meetingsOfDeal(busy, quiet).map((one) => one.id).sort(), ["held", "named", "soon"])
  const tasks = tasksOfDeal(busy, quiet).map((one) => one.id)
  assert.deepEqual(tasks.slice(0, 2), ["overdue", "later"], "dated tasks first, the soonest at the head")
  assert.equal(tasks.at(-1), "finished")
  assert.ok(tasks.includes("from-meeting"), "a task that came out of the deal's meeting is the deal's")
  assert.ok(tasks.includes("undated") && !tasks.includes("elsewhere"))
})

test("a deal's documents are its proposals, what its tasks made and what was written for its people", () => {
  const ids = docsOfDeal(busy, busy.deal.get("quiet")).map((one) => one.id).sort()
  assert.deepEqual(ids, ["for-bram", "made", "offer"], "a proposal for another deal is not shown, nor a stranger's document")
  assert.deepEqual(docsOfPerson(busy, busy.person.get("bram")).map((one) => one.id).sort(), ["for-bram", "offer", "other-deal"])
  const merged = toDocs([{ id: "D", propertiesByKey: { title: "Notes", kind: "Strategy", client: ["P"], created: "2026-12-01" } }], [{ id: "S", propertiesByKey: { title: "Offer", status: "Awaiting Approval", date: "2026-12-10", deal: ["Q-1"] } }])
  assert.deepEqual(merged.map((one) => [one.name, one.kind]), [["Offer", "Proposal"], ["Notes", "Strategy"]], "newest first, and a proposal is named as one")
  assert.deepEqual(merged[0].deals, ["q1"])
})

test("a person's meetings are those held with them, and their tasks are their deals'", () => {
  const bram = busy.person.get("bram")
  assert.deepEqual(meetingsOfPerson(busy, bram).map((one) => one.id).sort(), ["held", "soon"])
  assert.ok(tasksOfPerson(busy, bram).some((one) => one.id === "overdue"))
  assert.ok(!tasksOfPerson(busy, bram).some((one) => one.id === "elsewhere"))
  assert.equal(inPlay(busy, busy.person.get("hal")), true, "a meeting puts someone in play")
})

test("meetings split around now, and Home lists only those with someone or something the page knows", () => {
  const { ahead, past } = aroundNow(busy.meetings, NOW)
  assert.deepEqual(ahead.map((one) => one.id), ["sooner", "social", "soon", "stray"], "soonest first")
  assert.deepEqual(past.map((one) => one.id), ["held", "named"], "newest first")
  assert.deepEqual(comingUp(busy, NOW, 5).map((one) => one.id), ["sooner", "social", "soon"])
  assert.equal(nextMeeting(busy, busy.deal.get("quiet"), NOW).id, "soon")
})

test("a meeting held counts as contact, and a deal with one in the diary is in hand", () => {
  const quiet = busy.deal.get("quiet")
  assert.equal(lastTouch(busy, quiet, NOW), ago(4), "the meeting four days ago is later than the email a month ago")
  assert.equal(lastTouch(busy, quiet), ago(30), "without the time, meetings are left out")
  const why = Object.fromEntries(needsYou(busy, NOW, 14).map((one) => [one.deal.id, one.why]))
  assert.ok(!("quiet" in why))
  assert.equal(why.bare, "Nothing logged yet")
  const met = bookOf([deal("old", "Proposal", { meetings: ["m"] })], [], [], [], { meetings: [meeting("m", 40, [])] })
  assert.match(needsYou(met, NOW, 14)[0].why, /^Last contact /, "a meeting long ago does not keep a deal in hand")
})

test("a task's date is said in a word or two, and only a late one is marked", () => {
  assert.deepEqual(dueText({ due: day(2), done: false }, NOW), { text: "Due 2 days ago", late: true })
  assert.deepEqual(dueText({ due: day(0), done: false }, NOW), { text: "Due today", late: false })
  assert.deepEqual(dueText({ due: day(-1), done: false }, NOW), { text: "Due tomorrow", late: false })
  assert.deepEqual(dueText({ due: day(2), done: true }, NOW), { text: "", late: false })
  assert.deepEqual(dueText({ due: "", done: false }, NOW), { text: "", late: false })
  assert.ok(isOver("Done") && isOver("Cancelled") && isOver("Completed") && !isOver("In progress") && !isOver(""))
})
