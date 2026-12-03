import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"
import {
  AA_BODY,
  cardColours,
  contrastRatio,
  DEFAULT_COLOUR,
  filledText,
  hexToHsv,
  hsvToHex,
  mix,
  normaliseHex,
  NOTION_PRESETS,
  readableOn,
  tintedInk,
} from "../blocks/bright-up-callout/src/cardColour.ts"
import {
  docHasMark,
  docLength,
  docPlainText,
  editDoc,
  emptyDoc,
  formatRange,
  insertLines,
  fromPlainDoc,
  fromStoredDoc,
  line,
  lineText,
  locate,
  numberFor,
  SEP,
  setType,
  setTypes,
  sharedType,
  sliceDoc,
  shortcutFor,
  toggleChecked,
  toStoredDoc,
} from "../blocks/bright-up-callout/src/doc.ts"
import { isEmoji, normaliseIcon, toCard, toProperties } from "../blocks/bright-up-callout/src/card.ts"
import { toggleMark } from "../blocks/bright-up-callout/src/richText.ts"
import { linesFromHtml, linesFromText } from "../blocks/bright-up-callout/src/pasteContent.ts"
import { matchOptions } from "../blocks/bright-up-callout/src/lineOptions.ts"

const SRC = new URL("../blocks/bright-up-callout/src/", import.meta.url)

const texts = (doc) => doc.map(lineText)
const types = (doc) => doc.map((item) => item.type)

// ─── Colour maths ───────────────────────────────────────────────────────────

test("hex codes are normalised, and anything else is refused", () => {
  assert.equal(normaliseHex("337ea9"), "#337EA9")
  assert.equal(normaliseHex(" #3ae "), "#33AAEE")
  assert.equal(normaliseHex("#12345"), null)
  assert.equal(normaliseHex("blue"), null)
  assert.equal(normaliseHex(""), null)
})

test("the resting tint is the colour mixed into the page background", () => {
  assert.equal(mix("#000000", "#FFFFFF", 0.5), "#808080")
  const light = cardColours("#D44C47", "light")
  const dark = cardColours("#D44C47", "dark")
  assert.ok(contrastRatio(light.tint, "#FFFFFF") < 1.25, "light tint stays pale")
  assert.ok(contrastRatio(dark.tint, "#191919") < 1.5, "dark tint stays dark")
})

const SAMPLES = [
  ...NOTION_PRESETS.map((preset) => preset.hex),
  "#FFFFFF",
  "#000000",
  "#FFF4C2",
  "#F5F5F5",
  "#7FA88B",
  "#1B2A6B",
  "#00FF00",
  "#FF00FF",
  "#808080",
]

test("text passes AA in both states, in light and dark, for every sample colour", () => {
  for (const theme of ["light", "dark"]) {
    for (const hex of SAMPLES) {
      const colours = cardColours(hex, theme)
      assert.ok(contrastRatio(colours.ink, colours.tint) >= AA_BODY, `${theme} ${hex} at rest`)
      assert.ok(contrastRatio(colours.fillInk, colours.fill) >= AA_BODY, `${theme} ${hex} filled`)
    }
  }
})

test("resting text stays the colour itself whenever it already passes", () => {
  const navy = cardColours("#1B2A6B", "light")
  assert.equal(navy.ink, "#1B2A6B")
  assert.equal(navy.fill, "#1B2A6B")
})

test("a colour that fails is moved only as far as it needs to pass", () => {
  const ink = readableOn("#D44C47", "#FAEAE9")
  assert.notEqual(ink, "#D44C47")
  assert.ok(contrastRatio(ink, "#FAEAE9") >= AA_BODY)
  assert.ok(contrastRatio(ink, "#FAEAE9") < AA_BODY + 0.3, "not overshot")
})

test("filled text is white unless near-black reads better", () => {
  assert.equal(filledText("#1B2A6B"), "#FFFFFF")
  assert.equal(filledText("#FFF4C2"), "#191919")
})

test("an unreadable or missing colour falls back to blue", () => {
  assert.equal(cardColours("nonsense", "light").fill, cardColours(DEFAULT_COLOUR, "light").fill)
})

test("the picker's colours convert to hex and back without drifting", () => {
  assert.deepEqual(hexToHsv("#FF0000"), { h: 0, s: 100, v: 100 })
  assert.equal(hsvToHex({ h: 120, s: 100, v: 100 }), "#00FF00")
  assert.equal(hsvToHex({ h: 0, s: 0, v: 100 }), "#FFFFFF")
  assert.equal(hsvToHex({ h: 200, s: 50, v: 0 }), "#000000")
  for (const hex of [...SAMPLES, "#123456", "#ABCDEF", "#7F7F80"]) {
    assert.equal(hsvToHex(hexToHsv(hex)), hex, hex)
  }
})

test("the picker previews while dragging and saves once, when the drag ends", async () => {
  const picker = await readFile(new URL("HexPicker.tsx", SRC), "utf8")
  assert.match(picker, /onPointerMove[\s\S]{0,120}track\(/)
  assert.match(picker, /function finish\(\)[\s\S]{0,80}onPick\(/)
  assert.doesNotMatch(picker, /type="color"/, "the native picker looks different on every system")
})

// ─── The document ───────────────────────────────────────────────────────────

test("flat offsets count one character for each line break", () => {
  const doc = [line("p", "ab"), line("p", "cde")]
  assert.equal(docLength(doc), 6)
  assert.deepEqual(locate(doc, 2), { line: 0, offset: 2 })
  assert.deepEqual(locate(doc, 3), { line: 1, offset: 0 })
  assert.deepEqual(locate(doc, 6), { line: 1, offset: 3 })
})

test("Enter splits a line, and lists carry on", () => {
  const split = editDoc([line("h2", "Title")], 2, 2, SEP)
  assert.deepEqual(texts(split), ["Ti", "tle"])
  assert.deepEqual(types(split), ["h2", "p"])

  const list = editDoc([line("bullet", "one")], 3, 3, SEP)
  assert.deepEqual(types(list), ["bullet", "bullet"])

  const todo = editDoc([line("todo", "done", true)], 4, 4, SEP)
  assert.deepEqual(todo.map((item) => item.checked), [true, false])
})

test("Enter at the start of a line opens a line above and leaves it as it was", () => {
  const doc = editDoc([line("p", "intro"), line("h1", "Heading")], 6, 6, SEP)
  assert.deepEqual(texts(doc), ["intro", "", "Heading"])
  assert.deepEqual(types(doc), ["p", "p", "h1"])
})

test("deleting across a line break merges the lines into the first", () => {
  const doc = editDoc([line("h3", "ab"), line("bullet", "cd"), line("p", "ef")], 1, 4, "")
  assert.deepEqual(texts(doc), ["ad", "ef"])
  assert.deepEqual(types(doc), ["h3", "p"])
})

test("pasting several lines makes several lines", () => {
  const doc = editDoc([line("p", "ab")], 1, 1, `x${SEP}y${SEP}z`)
  assert.deepEqual(texts(doc), ["ax", "y", "zb"])
})

test("markdown shortcuts match Notion's", () => {
  assert.equal(shortcutFor("#"), "h1")
  assert.equal(shortcutFor("##"), "h2")
  assert.equal(shortcutFor("###"), "h3")
  assert.equal(shortcutFor("-"), "bullet")
  assert.equal(shortcutFor("*"), "bullet")
  assert.equal(shortcutFor("1."), "number")
  assert.equal(shortcutFor("[]"), "todo")
  assert.equal(shortcutFor("####"), null)
  assert.equal(shortcutFor("a"), null)
})

test("numbered items count within their run", () => {
  const doc = [line("number", "a"), line("number", "b"), line("p", "x"), line("number", "c")]
  assert.deepEqual([0, 1, 3].map((index) => numberFor(doc, index)), [1, 2, 1])
})

test("only to-dos tick, and changing type clears the tick", () => {
  const doc = [line("todo", "a"), line("p", "b")]
  assert.equal(toggleChecked(doc, 0)[0].checked, true)
  assert.equal(toggleChecked(doc, 1)[1].checked, false)
  assert.equal(setType(toggleChecked(doc, 0), 0, "bullet")[0].checked, false)
})

test("formatting applies across lines", () => {
  const doc = [line("p", "abc"), line("p", "def")]
  const bold = formatRange(doc, { start: 1, end: 6 }, (runs, start, end) => toggleMark(runs, start, end, "bold"))
  assert.equal(docHasMark(bold, { start: 1, end: 6 }, "bold"), true)
  assert.equal(docHasMark(bold, { start: 0, end: 1 }, "bold"), false)
  assert.deepEqual(texts(bold), ["abc", "def"])
})

// ─── Storage ────────────────────────────────────────────────────────────────

test("the document survives storing and reading back", () => {
  const doc = [line("h1", "Title"), line("todo", "Ship it", true), line("number", "First")]
  const back = fromStoredDoc(toStoredDoc(doc))
  assert.deepEqual(back, doc)
  assert.equal(fromStoredDoc("not json"), null)
  assert.equal(fromStoredDoc(""), null)
})

const row = (values) => ({ id: "r1", propertiesByKey: values })

test("a block with no row shows an empty card in the default colour", () => {
  const card = toCard(undefined)
  assert.deepEqual(card.doc, emptyDoc())
  assert.equal(card.colour, DEFAULT_COLOUR)
  assert.equal(card.icon, "")
})

test("stored content is used only while its words match Text", () => {
  const doc = [line("h2", "Hello"), line("bullet", "world")]
  const matched = toCard(row({ text: "Hello\nworld", content: toStoredDoc(doc), colour: "#d44c47" }))
  assert.deepEqual(types(matched.doc), ["h2", "bullet"])
  assert.equal(matched.colour, "#D44C47")

  const edited = toCard(row({ text: "Changed in the database", content: toStoredDoc(doc) }))
  assert.deepEqual(edited.doc, fromPlainDoc("Changed in the database"))
})

test("an invalid hex in the row is never shown, and never written", () => {
  assert.equal(toCard(row({ text: "", colour: "#zzz" })).colour, DEFAULT_COLOUR)
  const properties = toProperties({ doc: [line("p", "Hi")], colour: "#337EA9", icon: "💡" })
  assert.deepEqual(Object.keys(properties).sort(), ["colour", "content", "icon", "text"])
  assert.equal(docPlainText([line("p", "a"), line("p", "b")]), "a\nb")
})

test("an icon is one emoji, and typed words aren't taken as one", () => {
  assert.equal(normaliseIcon("👍🏽 thanks"), "👍🏽")
  assert.equal(normaliseIcon("  "), "")
  assert.equal(isEmoji("✨"), true)
  assert.equal(isEmoji("hello"), false)
})

// ─── Sandbox guards ─────────────────────────────────────────────────────────

test("the block uses no form elements", async () => {
  for (const file of await readdir(SRC)) {
    if (!file.endsWith(".tsx")) continue
    const code = (await readFile(new URL(file, SRC), "utf8")).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
    assert.doesNotMatch(code, /<form[\s>]/, `${file} renders a <form>`)
    assert.doesNotMatch(code, /type="submit"/, `${file} has a submit button`)
  }
})

test("the editor routes input through the model", async () => {
  const editor = await readFile(new URL("DocEditor.tsx", SRC), "utf8")
  assert.match(editor, /addEventListener\("beforeinput"/)
  assert.match(editor, /event\.preventDefault\(\)[\s\S]{0,3000}editDoc\(/)
  assert.doesNotMatch(editor, /execCommand/)
})

test("links open through Notion, and the card itself is not a link", async () => {
  const editor = await readFile(new URL("DocEditor.tsx", SRC), "utf8")
  const app = await readFile(new URL("App.tsx", SRC), "utf8")
  assert.match(editor, /openExternalUrl\(link\.title\)/)
  assert.doesNotMatch(app, /openExternalUrl|<a\s/)
})

test("reduced motion keeps the colour change but drops the grow", async () => {
  const css = await readFile(new URL("index.css", SRC), "utf8")
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
  assert.match(reduced, /transform: none/)
  assert.match(reduced, /background-color 150ms/)
})

// ─── Filled text, tinted like the palette's swatch labels ───────────────────

test("filled text is a tint of the card's colour, and still passes AA", () => {
  const lilac = tintedInk("#D7C0D0")
  const navy = tintedInk("#1B2A6B")
  assert.notEqual(lilac, "#191919", "a dark purple, not near-black")
  assert.notEqual(navy, "#FFFFFF", "a pale blue, not white")
  assert.ok(contrastRatio(lilac, "#D7C0D0") >= AA_BODY)
  assert.ok(contrastRatio(navy, "#1B2A6B") >= AA_BODY)
})

// ─── Turn into, the / menu and moving lines ─────────────────────────────────

test("Turn into changes every line the selection touches", () => {
  const doc = [line("p", "ab"), line("bullet", "cd"), line("p", "ef")]
  const turned = setTypes(doc, { start: 1, end: 4 }, "h2")
  assert.deepEqual(types(turned), ["h2", "h2", "p"])
  assert.equal(sharedType(turned, { start: 0, end: 4 }), "h2")
  assert.equal(sharedType(doc, { start: 0, end: 4 }), null)
})

test("the / menu matches as Notion does", () => {
  assert.deepEqual(matchOptions("h2").map((option) => option.type), ["h2"])
  assert.deepEqual(matchOptions("head").map((option) => option.type), ["h1", "h2", "h3"])
  assert.deepEqual(matchOptions("todo").map((option) => option.type), ["todo"])
  assert.equal(matchOptions("").length, 7)
  assert.equal(matchOptions("zzz").length, 0)
})

test("pasted lines join the text around the caret", () => {
  const doc = [line("p", "Hello world")]
  const { doc: pasted, caret } = insertLines(doc, 6, 6, [line("p", "big"), line("bullet", "new ")])
  assert.deepEqual(texts(pasted), ["Hello big", "new world"])
  assert.deepEqual(types(pasted), ["p", "bullet"])
  assert.equal(caret, 14)
})

test("blocks pasted at either end of a line go in as lines of their own", () => {
  const doc = [line("bullet", "Item"), line("p", "next")]
  const end = insertLines(doc, 4, 4, [line("h3", "Heading")])
  assert.deepEqual(texts(end.doc), ["Item", "Heading", "next"])
  assert.deepEqual(types(end.doc), ["bullet", "h3", "p"])
  assert.equal(end.caret, 12)
  const start = insertLines(doc, 5, 5, [line("bullet", "a"), line("bullet", "b")])
  assert.deepEqual(texts(start.doc), ["Item", "a", "b", "next"])
  const words = insertLines(doc, 4, 4, [line("p", " more")])
  assert.deepEqual(texts(words.doc), ["Item more", "next"], "plain words still join the line")
})

test("a pasted heading takes over an empty line, but plain words keep a heading", () => {
  const empty = insertLines([line("p", "")], 0, 0, [line("h2", "Title")]).doc
  assert.deepEqual(types(empty), ["h2"])
  const intoHeading = insertLines([line("h1", "")], 0, 0, [line("p", "words")]).doc
  assert.deepEqual(types(intoHeading), ["h1"])
})

test("a drag within the card moves its lines with their types", () => {
  const doc = [line("h2", "Title"), line("bullet", "one"), line("p", "end")]
  const lines = sliceDoc(doc, { start: 6, end: 9 })
  assert.deepEqual(types(lines), ["bullet"])
  assert.deepEqual(texts(lines), ["one"])
})

// ─── Reading pasted and dropped content ─────────────────────────────────────

const el = (tag, attrs = {}, ...children) => ({
  nodeType: 1,
  nodeName: tag.toUpperCase(),
  nodeValue: null,
  childNodes: children.map((child) => (typeof child === "string" ? { nodeType: 3, nodeName: "#text", nodeValue: child, childNodes: [] } : child)),
  getAttribute: (name) => (name in attrs ? attrs[name] : null),
})

test("HTML from Notion keeps headings, lists, to-dos and marks, and drops colours", () => {
  const body = el(
    "body",
    {},
    el("h2", {}, "Launch"),
    el("p", {}, "Before ", el("strong", {}, "Friday"), " see ", el("a", { href: "https://example.com" }, "notes")),
    el("ul", {}, el("li", {}, "Copy"), el("li", {}, el("div", {}, "Contrast"))),
    el("ol", {}, el("li", {}, "First")),
    el("ul", { class: "to-do-list" }, el("li", {}, el("div", { class: "checkbox checkbox-on" }), el("span", {}, "Ship"))),
    el("p", {}, el("span", { style: "color: rgb(212, 76, 71); font-weight: 600" }, "Red bold"))
  )
  const lines = linesFromHtml(body)
  assert.deepEqual(types(lines), ["h2", "p", "bullet", "bullet", "number", "todo", "p"])
  assert.deepEqual(texts(lines), ["Launch", "Before Friday see notes", "Copy", "Contrast", "First", "Ship", "Red bold"])
  assert.equal(lines[5].checked, true)
  const runs = lines[1].segments
  assert.ok(runs.some((run) => run.text === "Friday" && run.bold))
  assert.ok(runs.some((run) => run.text === "notes" && run.href === "https://example.com"))
  assert.ok(lines[6].segments.every((run) => run.bold && run.colour === "default"), "bold kept, colour dropped")
})

test("content copied from another card keeps its lines", () => {
  const body = el(
    "body",
    {},
    el("div", { class: "line line-h3" }, "Heading"),
    el("div", { class: "line line-todo", "data-checked": "true" }, el("span", { class: "rt-bold" }, "Done"))
  )
  const lines = linesFromHtml(body)
  assert.deepEqual(types(lines), ["h3", "todo"])
  assert.equal(lines[1].checked, true)
  assert.equal(lines[1].segments[0].bold, true)
})

test("plain text from Notion is read as Markdown", () => {
  const lines = linesFromText("# Big\n## Medium\n- item\n1. first\n- [x] done\n[] open\nplain")
  assert.deepEqual(types(lines), ["h1", "h2", "bullet", "number", "todo", "todo", "p"])
  assert.deepEqual(texts(lines), ["Big", "Medium", "item", "first", "done", "open", "plain"])
  assert.deepEqual(lines.map((item) => item.checked), [false, false, false, false, true, false, false])
})
