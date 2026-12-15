import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { bookOf, byUrgency, glanceOf, heardLately, gmailDraft, gmailThreads, inPlay, money, needsYou, peopleList, planBoard, settled, stageMoves, touchLink, withStages } from "../workers/hearth/blocks/hearth/src/crm.ts"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n")
const NOW = new Date("2026-12-14T12:00:00Z")
const ago = (days) => new Date(NOW.getTime() - days * 86400000).toISOString()

const deal = (id, stage, extra = {}) => ({ id, name: id, stage, closeBy: "", contacted: "", notes: "", people: [], companies: [], row: { id }, ...extra })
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

test("the worker asks for the four databases it shows and never the messages tracker", () => {
  const source = read("workers/hearth/src/index.ts")
  for (const key of ["deals", "contacts", "companies", "activity"]) assert.match(source, new RegExp(`\\b${key}: \\{`))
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
  for (const file of ["contacts", "deals", "companies", "activity"]) {
    const data = read(`workers/hearth/data/worker_${file}.json`)
    for (const [address] of data.matchAll(/[\w.+-]+@[\w.-]+/g)) assert.match(address, /@example\.com$/)
    for (const [url] of data.matchAll(/https?:\/\/[^"\s]+/g)) assert.match(url, /example|mail\.google\.com\/mail\/u\/0\/#inbox\/example|linkedin\.com\/in\/example-/)
  }
})
