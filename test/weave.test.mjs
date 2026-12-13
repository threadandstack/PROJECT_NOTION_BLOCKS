import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { blocks, inline } from "../workers/weave/blocks/weave/src/markdown.ts"
import {
  chunk,
  countWords,
  dayOnly,
  dayText,
  DRAFT_LIMIT,
  fits,
  ITEM_SIZE,
  KIND_ORDER,
  KINDS,
  pieceName,
  planLibrary,
  readingMinutes,
  readingText,
  shelfOf,
  slugOf,
  toPieces,
  whereText,
} from "../workers/weave/blocks/weave/src/pieces.ts"
import * as body from "../workers/weave/src/weave-body.ts"

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n")

const row = (id, properties) => ({ id, propertiesByKey: properties })

// ── The page and the worker agree ────────────────────────────────────────────

test("every property key the page uses is declared for its database in the worker", () => {
  const worker = read("../workers/weave/src/index.ts")
  const section = worker.slice(worker.indexOf('worker.customBlock("weave"'), worker.indexOf("// ─── Weave's body copy"))
  const article = worker.slice(worker.indexOf("const weaveArticle = {"), worker.indexOf('worker.customBlock("weave"'))
  for (const kind of KIND_ORDER) {
    const info = KINDS[kind]
    const start = section.indexOf(`    ${info.source}: {`)
    assert.ok(start > 0, `${info.source} is not declared`)
    const next = section.indexOf("\n    },\n", start)
    const declared = section.slice(start, next) + (kind === "event" ? "" : article)
    for (const key of ["title", "standfirst", "draft", ...info.fields.map((field) => field.key)]) {
      assert.ok(new RegExp(`\\b${key}: (\\{|weaveDraft)`).test(declared), `${info.source}.${key} is not declared`)
    }
  }
})

test("the page may read, change and add to each database, and nothing more", () => {
  const worker = read("../workers/weave/src/index.ts")
  const section = worker.slice(worker.indexOf('worker.customBlock("weave"'), worker.indexOf("// ─── Weave's body copy"))
  for (const kind of KIND_ORDER) {
    for (const action of ["page.read", "page.update", "page.insert"]) {
      assert.ok(section.includes(`{ action: "${action}", resource: "data_source:${KINDS[kind].source}" }`), `${action} on ${KINDS[kind].source}`)
    }
  }
  assert.ok(!section.includes("page.delete"))
})

test("the draft column has one name, and the page and the worker cut text the same way", () => {
  assert.equal(body.DRAFT_PROPERTY, "Weave draft")
  assert.equal(body.ITEM_SIZE, ITEM_SIZE)
  assert.equal(body.DRAFT_LIMIT, DRAFT_LIMIT)
  const text = "é😀 word ".repeat(900)
  assert.deepEqual(body.chunk(text), chunk(text))
})

test("the webhook addresses are blank in the repository", () => {
  const config = read("../workers/weave/blocks/weave/src/config.ts")
  assert.match(config, /export const SET_WEBHOOK: string = ""/)
  assert.match(config, /export const PULL_WEBHOOK: string = ""/)
})

// ── Shared with the other Daybreak pages ─────────────────────────────────────

test("the photograph is chosen by the same rule as on Lightful: pool.ts is the same file", () => {
  assert.equal(read("../workers/weave/blocks/weave/src/pool.ts"), read("../blocks/lightful/src/pool.ts"))
})

test("the parts of the day are cut where Lightful cuts them: photos.ts is the same file", () => {
  assert.equal(read("../workers/weave/blocks/weave/src/photos.ts"), read("../blocks/lightful/src/photos.ts"))
})

test("Weave has no form: Notion's sandbox blocks form submission", () => {
  const folder = new URL("../workers/weave/blocks/weave/src/", import.meta.url)
  const files = readdirSync(folder).filter((file) => /\.tsx?$/.test(file))
  assert.ok(files.length > 5)
  for (const file of files) {
    assert.ok(!/<form[\s>]|onSubmit=/.test(readFileSync(new URL(file, folder), "utf8")), `${file} uses a form`)
  }
})

test("nothing typed is ever treated as HTML", () => {
  const folder = new URL("../workers/weave/blocks/weave/src/", import.meta.url)
  for (const file of readdirSync(folder).filter((name) => /\.tsx?$/.test(name))) {
    assert.ok(!/dangerouslySetInnerHTML|innerHTML/.test(readFileSync(new URL(file, folder), "utf8")), `${file} sets HTML`)
  }
})

// ── Pieces and the library ───────────────────────────────────────────────────

test("a row becomes a piece, with the writing read from the draft column", () => {
  const [piece] = toPieces("blog", [row("a", { title: " A title ", standfirst: "Under it", status: "In progress", stage: "Draft", date: "2026-12-18", draft: "Words" })])
  assert.deepEqual(
    { id: piece.id, kind: piece.kind, title: piece.title, standfirst: piece.standfirst, status: piece.status, stage: piece.stage, date: piece.date, draft: piece.draft },
    { id: "a", kind: "blog", title: "A title", standfirst: "Under it", status: "In progress", stage: "Draft", date: "2026-12-18", draft: "Words" }
  )
  const [empty] = toPieces("event", [row("b", {})])
  assert.deepEqual([empty.title, empty.stage, empty.date, empty.draft], ["", "", undefined, ""])
})

test("an untitled piece is called by its first words", () => {
  assert.equal(pieceName({ title: "", draft: "" }), "Untitled")
  assert.equal(pieceName({ title: "Named", draft: "# Other" }), "Named")
  assert.equal(pieceName({ title: "", draft: "\n\n## The quiet case\n\nMore" }), "The quiet case")
  assert.ok(pieceName({ title: "", draft: "word ".repeat(40) }).endsWith("…"))
})

test("pieces go on the right shelf", () => {
  assert.equal(shelfOf({ status: "In progress", stage: "Draft", draft: "" }), "writing")
  assert.equal(shelfOf({ status: "Not started", stage: "Idea", draft: "" }), "ideas")
  assert.equal(shelfOf({ status: "Not started", stage: "Idea", draft: "Begun" }), "writing")
  assert.equal(shelfOf({ status: "Live", stage: "Draft", draft: "" }), "out")
  assert.equal(shelfOf({ status: "Live - Double Width", stage: "", draft: "" }), "out")
  assert.equal(shelfOf({ status: "Ready", stage: "Published", draft: "" }), "out")
  assert.equal(shelfOf({ status: "Live", stage: "Archived", draft: "" }), "archived")
  // An event has no stage.
  assert.equal(shelfOf({ status: "Not started", stage: "", draft: "" }), "ideas")
  assert.equal(shelfOf({ status: "Draft", stage: "", draft: "" }), "writing")
  // "Delivered" is not "Live": only the first word counts.
  assert.equal(shelfOf({ status: "Lively", stage: "", draft: "" }), "writing")
})

test("where a piece is, in a word", () => {
  assert.equal(whereText({ status: "In progress", stage: "Draft" }), "Draft")
  assert.equal(whereText({ status: "Live - Double Width", stage: "Published" }), "Live - Double Width")
  assert.equal(whereText({ status: "Draft", stage: "" }), "Draft")
  assert.equal(whereText({ status: "", stage: "" }), "No status")
})

test("the library puts the fullest drafts first and what is out newest first", () => {
  const pieces = [
    ...toPieces("blog", [
      row("short", { title: "Short", stage: "Draft", draft: "two words" }),
      row("long", { title: "Long", stage: "Draft", draft: "rather more words than that one" }),
      row("old", { title: "Old", stage: "Published", status: "Live", date: "2025-01-01" }),
      row("idea", { title: "Idea", stage: "Idea" }),
    ]),
    ...toPieces("event", [row("new", { title: "New", status: "Live", date: "2026-10-03T18:00:00.000+01:00" })]),
  ]
  const all = planLibrary(pieces)
  assert.deepEqual(all.writing.map((piece) => piece.id), ["long", "short"])
  assert.deepEqual(all.out.map((piece) => piece.id), ["new", "old"])
  assert.deepEqual(all.ideas.map((piece) => piece.id), ["idea"])
  const events = planLibrary(pieces, "event")
  assert.deepEqual([events.writing.length, events.out.length, events.ideas.length], [0, 1, 0])
})

test("dates read as a day", () => {
  const now = new Date(2026, 11, 13)
  assert.equal(dayText("2026-12-18", now), "18 Dec")
  assert.equal(dayText("2025-12-02", now), "2 Dec 2025")
  assert.equal(dayText("2026-10-03T18:00:00.000+01:00", now), "3 Oct")
  assert.equal(dayText(undefined, now), "")
  assert.equal(dayOnly("2026-10-03T18:00:00.000+01:00"), "2026-10-03")
  assert.equal(dayOnly(""), "")
})

// ── The writing ──────────────────────────────────────────────────────────────

test("words are counted without Markdown's marks", () => {
  assert.equal(countWords(""), 0)
  assert.equal(countWords("# A heading\n\nTwo **bold** words, and a [link](https://example.com/a-long-address)."), 8)
  assert.equal(countWords("- one\n- two\n\n> three\n\n---"), 3)
  assert.equal(countWords("```\ncode here\n```\nafter"), 1)
})

test("reading time is whole minutes and never none", () => {
  assert.equal(readingMinutes(0), 1)
  assert.equal(readingMinutes(230), 1)
  assert.equal(readingMinutes(700), 3)
  assert.equal(readingMinutes(1000, 200), 5)
  assert.equal(readingText(4), "4 min read")
})

test("writing is cut into pieces Notion takes and joins back whole", () => {
  assert.deepEqual(chunk(""), [])
  assert.deepEqual(chunk("short"), ["short"])
  const text = "a".repeat(4500)
  const pieces = chunk(text)
  assert.deepEqual(pieces.map((piece) => piece.length), [2000, 2000, 500])
  assert.equal(pieces.join(""), text)
})

test("a cut never splits an emoji in two", () => {
  const text = "a".repeat(1999) + "😀" + "b".repeat(10)
  const pieces = chunk(text)
  assert.equal(pieces[0].length, 1999)
  assert.ok(pieces[1].startsWith("😀"))
  assert.equal(pieces.join(""), text)
  for (const piece of pieces) assert.ok(piece.length <= 2000)
})

test("the draft column has a limit, and the page knows it", () => {
  assert.ok(fits("a".repeat(DRAFT_LIMIT)))
  assert.ok(!fits("a".repeat(DRAFT_LIMIT + 1)))
})

test("a slug is made from a title", () => {
  assert.equal(slugOf("Systems for Small Teams!"), "systems-for-small-teams")
  assert.equal(slugOf("  Café & crème  "), "cafe-creme")
})

// ── Markdown, read ───────────────────────────────────────────────────────────

test("blocks: headings, paragraphs, lists, quotes, rules and code", () => {
  const read = blocks("# One\n\nA line\nthat wraps.\n\n- a\n- b\n\n1. first\n2. second\n\n> said\n> twice\n\n---\n\n```\nx = 1\n```\n#### Deep")
  assert.deepEqual(read.map((block) => block.type), ["heading", "paragraph", "list", "list", "quote", "rule", "code", "heading"])
  assert.equal(read[0].level, 1)
  assert.deepEqual(read[1].children, [{ type: "text", text: "A line that wraps." }])
  assert.equal(read[2].ordered, false)
  assert.equal(read[2].items.length, 2)
  assert.equal(read[3].ordered, true)
  assert.deepEqual(read[4].children, [{ type: "text", text: "said twice" }])
  assert.equal(read[6].text, "x = 1")
  assert.equal(read[7].level, 3)
  assert.deepEqual(blocks("   \n\n"), [])
})

test("a list straight after a paragraph is still a list", () => {
  assert.deepEqual(blocks("Three things:\n- a\n- b").map((block) => block.type), ["paragraph", "list"])
})

test("inline: bold, italic, code and links, and nesting", () => {
  assert.deepEqual(inline("plain"), [{ type: "text", text: "plain" }])
  assert.deepEqual(inline("a **b** c"), [{ type: "text", text: "a " }, { type: "strong", children: [{ type: "text", text: "b" }] }, { type: "text", text: " c" }])
  assert.deepEqual(inline("*i* and _j_"), [{ type: "em", children: [{ type: "text", text: "i" }] }, { type: "text", text: " and " }, { type: "em", children: [{ type: "text", text: "j" }] }])
  assert.deepEqual(inline("`a*b*`"), [{ type: "code", text: "a*b*" }])
  assert.deepEqual(inline("[the **link**](https://example.com)"), [
    { type: "link", href: "https://example.com", children: [{ type: "text", text: "the " }, { type: "strong", children: [{ type: "text", text: "link" }] }] },
  ])
  // An underscore inside a word is not italic.
  assert.deepEqual(inline("snake_case_name"), [{ type: "text", text: "snake_case_name" }])
})

test("HTML typed into a piece stays as the text it is", () => {
  assert.deepEqual(blocks("<script>alert(1)</script>"), [{ type: "paragraph", children: [{ type: "text", text: "<script>alert(1)</script>" }] }])
})

// ── The worker's side of body copy ───────────────────────────────────────────

test("a request names one page, by id", () => {
  assert.deepEqual(body.parseRequest('{"pageId":"12345678-90AB-cdef-1234-567890abcdef"}'), { ok: true, pageId: "1234567890abcdef1234567890abcdef" })
  assert.deepEqual(body.parseRequest('{"pageId":"1234567890abcdef1234567890abcdef"}'), { ok: true, pageId: "1234567890abcdef1234567890abcdef" })
  assert.equal(body.parseRequest("not json").ok, false)
  assert.equal(body.parseRequest("null").ok, false)
  assert.equal(body.parseRequest('{"pageId":"../../etc"}').ok, false)
  assert.equal(body.parseRequest('{"pageId":42}').ok, false)
  assert.equal(body.parseRequest("{}").ok, false)
})

test("a page is only touched when it sits in a listed database", () => {
  const blogs = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
  const allowed = body.allowedIds(` ${blogs} , nonsense, BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB`)
  assert.deepEqual(allowed, ["a".repeat(32), "b".repeat(32)])
  assert.ok(body.isAllowed({ type: "data_source_id", data_source_id: blogs, database_id: "c".repeat(32) }, allowed))
  assert.ok(body.isAllowed({ type: "database_id", database_id: "b".repeat(32) }, allowed))
  assert.ok(!body.isAllowed({ type: "page_id", page_id: "a".repeat(32) }, allowed))
  assert.ok(!body.isAllowed({ type: "database_id", database_id: "d".repeat(32) }, allowed))
  assert.ok(!body.isAllowed(undefined, allowed))
  // With nothing listed, everything is refused.
  assert.deepEqual(body.allowedIds(undefined), [])
  assert.ok(!body.isAllowed({ database_id: "a".repeat(32) }, []))
})

test("the worker writes the draft in pieces and reads it back whole", () => {
  const text = "word 😀 ".repeat(700)
  const written = body.toRichText(text)
  assert.ok(written.length > 1)
  for (const item of written) assert.ok(item.text.content.length <= 2000)
  assert.equal(body.fromRichText(written), text)
  // As Notion gives it back.
  assert.equal(body.fromRichText([{ plain_text: "one " }, { plain_text: "two" }, null, {}]), "one two")
  assert.equal(body.fromRichText(undefined), "")
  assert.ok(body.fits("a".repeat(body.DRAFT_LIMIT)))
  assert.ok(!body.fits("a".repeat(body.DRAFT_LIMIT + 1)))
})

test("both webhooks refuse before they change anything", () => {
  const worker = read("../workers/weave/src/index.ts")
  const section = worker.slice(worker.indexOf("// ─── Weave's body copy"))
  // The database check comes before the Markdown calls in each.
  for (const name of ["weaveSet", "weavePull"]) {
    const hook = section.slice(section.indexOf(`worker.webhook("${name}"`))
    const check = hook.indexOf("weavePiece(")
    const change = Math.min(...["updateMarkdown(", "pages.update("].map((call) => hook.indexOf(call)).filter((at) => at > 0))
    assert.ok(check > 0 && check < change, `${name} checks the page first`)
  }
  // An empty draft never wipes a body; child pages are never deleted.
  assert.match(section, /if \(!text\.trim\(\)\)/)
  assert.match(section, /allow_deleting_content: false/)
  // Half a body is never brought in.
  assert.match(section, /body\.truncated \|\| !fits\(body\.markdown\)/)
})
