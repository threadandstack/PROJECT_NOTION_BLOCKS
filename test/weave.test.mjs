import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { blocks, inline } from "../workers/weave/blocks/weave/src/markdown.ts"
import { lineAt, lineParts } from "../workers/weave/blocks/weave/src/marks.ts"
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

test("the photograph is chosen by the same rule as on Lightsmith: pool.ts is the same file", () => {
  assert.equal(read("../workers/weave/blocks/weave/src/pool.ts"), read("../blocks/lightsmith/src/pool.ts"))
})

test("the parts of the day are cut where Lightsmith cuts them: photos.ts is the same file", () => {
  assert.equal(read("../workers/weave/blocks/weave/src/photos.ts"), read("../blocks/lightsmith/src/photos.ts"))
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
  const read = blocks("# One\n\nA line\nand another.\n\n- a\n- b\n\n1. first\n2. second\n\n> said\n> twice\n\n---\n\n```\nx = 1\n```\n#### Deep")
  assert.deepEqual(read.map((block) => block.type), ["heading", "paragraph", "paragraph", "list", "list", "quote", "rule", "code", "heading"])
  assert.equal(read[0].level, 1)
  // As in Notion, one Enter starts a new paragraph.
  assert.deepEqual(read[1].children, [{ type: "text", text: "A line" }])
  assert.equal(read[3].ordered, false)
  assert.equal(read[3].items.length, 2)
  assert.equal(read[4].ordered, true)
  assert.deepEqual(read[5].children, [{ type: "text", text: "said" }, { type: "break" }, { type: "text", text: "twice" }])
  assert.equal(read[7].text, "x = 1")
  assert.equal(read[8].level, 3)
  assert.deepEqual(blocks("   \n\n"), [])
})

test("Notion's blocks: callouts, columns, toggles, tables, to-dos and what only shows in Notion", () => {
  const callout = blocks('<callout icon="💡" color="gray_bg">\n\t**Bold** start<br>next line\n\t- a point\n</callout>\nAfter')
  assert.deepEqual(callout.map((block) => block.type), ["callout", "paragraph"])
  assert.equal(callout[0].icon, "💡")
  assert.deepEqual(callout[0].blocks.map((block) => block.type), ["paragraph", "list"])
  // A custom emoji is an address, not a character, so it is left out.
  assert.equal(blocks('<callout icon="notion://custom_emoji/a/b" color="blue_bg">\n\tText\n</callout>')[0].icon, "")

  const columns = blocks('<columns>\n\t<column ratio="50">\n\t\tLeft\n\t\t<empty-block/>\n\t</column>\n\t<column ratio="50">\n\t\t<callout color="gray_bg">\n\t\t\tRight\n\t\t</callout>\n\t</column>\n</columns>')
  assert.equal(columns[0].type, "columns")
  assert.deepEqual(columns[0].columns.map((column) => column.map((block) => block.type)), [["paragraph"], ["callout"]])

  const toggle = blocks("<details>\n<summary>**Open me**</summary>\n\tInside.\n\t- one\n</details>\n<details>\n<summary>Second</summary>\n\tMore.\n</details>")
  assert.deepEqual(toggle.map((block) => block.type), ["toggle", "toggle"])
  assert.deepEqual(toggle[0].blocks.map((block) => block.type), ["paragraph", "list"])

  const table = blocks('<table header-row="true">\n<tr>\n<td>Right</td>\n<td>Time</td>\n</tr>\n<tr>\n<td>**Access**</td>\n<td>30 days</td>\n</tr>\n</table>')
  assert.equal(table[0].header, true)
  assert.equal(table[0].rows.length, 2)
  assert.deepEqual(table[0].rows[1][1], [{ type: "text", text: "30 days" }])

  const todos = blocks("- [ ] To do\n- [x] Done")
  assert.equal(todos[0].kind, "todo")
  assert.deepEqual(todos[0].items.map((item) => item.checked), [false, true])

  assert.deepEqual(blocks("![The room](https://example.com/a.jpg?x=1)"), [{ type: "picture", caption: "The room" }])
  assert.deepEqual(blocks('<database url="https://app.notion.com/p/abc" inline="true">Tools</database>'), [{ type: "elsewhere", what: "Database", name: "Tools" }])
  assert.deepEqual(blocks("<table_of_contents/>\n<empty-block/>"), [])
})

test("children: a list within a list, and a toggle heading's contents", () => {
  const nested = blocks("- outer\n\t- inner\n\t- inner two\n- next")
  assert.equal(nested.length, 1)
  assert.equal(nested[0].items.length, 2)
  assert.equal(nested[0].items[0].blocks[0].items.length, 2)
  const heading = blocks('### Part 1 {toggle="true"}\n\tBeneath it.')
  assert.deepEqual(heading.map((block) => block.type), ["heading", "paragraph"])
  assert.deepEqual(heading[0].children, [{ type: "text", text: "Part 1" }])
})

test("inline: line breaks, colours, mentions, strikes and escapes", () => {
  assert.deepEqual(inline("one<br>two"), [{ type: "text", text: "one" }, { type: "break" }, { type: "text", text: "two" }])
  assert.deepEqual(inline('<span color="red">**any**</span>'), [{ type: "colour", colour: "red", children: [{ type: "strong", children: [{ type: "text", text: "any" }] }] }])
  assert.deepEqual(inline('See <mention-page url="https://app.notion.com/p/abc">Data Guarantee</mention-page>.'), [{ type: "text", text: "See " }, { type: "mention", text: "Data Guarantee" }, { type: "text", text: "." }])
  assert.deepEqual(inline("~~gone~~"), [{ type: "strike", children: [{ type: "text", text: "gone" }] }])
  assert.deepEqual(inline("**Version 1.0** \\| Last"), [{ type: "strong", children: [{ type: "text", text: "Version 1.0" }] }, { type: "text", text: " | Last" }])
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

// ── The writing surface: words forward, marks back ───────────────────────────

const quiet = (line) => lineParts(line).filter((part) => part.quiet).map((part) => part.text)

test("the parts of a line, joined, are the line exactly", () => {
  const lines = [
    "",
    "Plain words, nothing else.",
    "## A heading {toggle=\"true\"}",
    "\t- [x] a **done** thing with `code` and ~~a cut~~",
    "<callout icon=\"💡\" color=\"gray_bg\">",
    "\tA [link](https://example.com/a_b) and ![a picture](https://example.com/p.png)",
    "</callout>",
    "a < b and b > c, 2 * 3 * 4",
    "<empty-block/>",
    "1. First<br>second",
  ]
  for (const line of lines) assert.equal(lineParts(line).map((part) => part.text).join(""), line)
})

test("a heading's hashes, a bullet and a to-do box are marks; the words are not", () => {
  assert.deepEqual(quiet("## Where it began"), ["## "])
  assert.deepEqual(quiet("- a point"), ["- "])
  assert.deepEqual(quiet("\t- [ ] to do"), ["- [ ] "])
  assert.deepEqual(quiet("12. twelfth"), ["12. "])
  assert.deepEqual(quiet("> said"), ["> "])
})

test("Notion's tags and block settings are marks", () => {
  assert.deepEqual(quiet("<callout icon=\"💡\" color=\"gray_bg\">"), ["<callout icon=\"💡\" color=\"gray_bg\">"])
  assert.deepEqual(quiet("one<br>two"), ["<br>"])
  assert.deepEqual(quiet("## Fold {toggle=\"true\"}"), ["## ", "{toggle=\"true\"}"])
  assert.deepEqual(quiet("A <span color=\"red\">warm</span> word"), ["<span color=\"red\">", "</span>"])
})

test("a link's brackets and address are marks, its words are not", () => {
  assert.deepEqual(quiet("See [the notes](https://example.com/x_y)."), ["[", "](https://example.com/x_y)"])
  assert.deepEqual(quiet("![Dawn](https://example.com/dawn.png)"), ["![", "](https://example.com/dawn.png)"])
})

test("sums and comparisons in prose are left alone, apart from a lone star", () => {
  assert.deepEqual(quiet("a < b and b > c"), [])
  assert.deepEqual(quiet("snake_case_name stays whole"), [])
})

test("the caret's line is counted from the start of the writing", () => {
  assert.equal(lineAt("one\ntwo\nthree", 0), 0)
  assert.equal(lineAt("one\ntwo\nthree", 4), 1)
  assert.equal(lineAt("one\ntwo\nthree", 99), 2)
})

test("the second shade is shown only as far as the photograph is bright behind the writing", async () => {
  const { COLS, ROWS, contrastOn } = await import("../workers/weave/blocks/weave/src/shade.ts")
  const { paleOfLight } = await import("../workers/weave/blocks/weave/src/pale.ts")
  const flat = (value) => Array.from({ length: COLS * ROWS }, () => value)
  assert.equal(paleOfLight(flat(0.01)), 0)
  assert.ok(paleOfLight(flat(1)) > 0.95)
  // A mid-grey photograph needs none of it: the first shade is enough for the faintest ink.
  assert.equal(paleOfLight(flat(0.2)), 0)
  // One bright part anywhere under the words is enough to call for it.
  const patch = flat(0.01).map((value, at) => (at === COLS + 2 ? 0.9 : value))
  assert.ok(paleOfLight(patch) > 0.7)
  // On pure white the two shades together carry the faintest ink to 4.5 to 1.
  assert.ok(contrastOn(1, 1 - (1 - 0.61) * (1 - 0.36), 0.68) >= 4.5)
})
