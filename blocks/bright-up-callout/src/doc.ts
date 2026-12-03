import {
  fromStored,
  hasMark,
  merge,
  PLAIN,
  plainText,
  replaceRange,
  sharedValue,
  toStored,
  type Mark,
  type Segment,
} from "./richText.ts"

/**
 * The callout's content: lines, each a paragraph, heading, list item or to-do,
 * holding formatted runs. A custom block can't hold real Notion blocks, so this
 * imitates the ones a callout usually contains.
 *
 * The editor works in flat character offsets across the whole document, with
 * each line break counting as one character (SEP), so selections and edits can
 * cross lines. Everything here is pure, so it is tested with `node --test`.
 */

export type LineType = "p" | "h1" | "h2" | "h3" | "bullet" | "number" | "todo"

export const LINE_TYPES: LineType[] = ["p", "h1", "h2", "h3", "bullet", "number", "todo"]

export type Line = { type: LineType; checked: boolean; segments: Segment[] }

export type Doc = Line[]

/** The break between two lines, in flat text. A "\n" inside a line is a soft break (Shift+Enter). */
export const SEP = " "

export type Offsets = { start: number; end: number }

export function line(type: LineType = "p", text = "", checked = false): Line {
  return { type, checked, segments: text ? merge([{ ...PLAIN, text }]) : [] }
}


export function emptyDoc(): Doc {
  return [line()]
}

export function lineText(item: Line): string {
  return plainText(item.segments)
}

/** Where each line starts in flat offsets. */
export function lineStarts(doc: Doc): number[] {
  const starts: number[] = []
  let at = 0
  for (const item of doc) {
    starts.push(at)
    at += lineText(item).length + 1
  }
  return starts
}

export function docLength(doc: Doc): number {
  return doc.reduce((total, item) => total + lineText(item).length, 0) + doc.length - 1
}

/** The line a flat offset falls in, and the offset within it. */
export function locate(doc: Doc, flat: number): { line: number; offset: number } {
  const starts = lineStarts(doc)
  for (let index = doc.length - 1; index >= 0; index--) {
    if (flat >= starts[index]) {
      return { line: index, offset: Math.min(flat - starts[index], lineText(doc[index]).length) }
    }
  }
  return { line: 0, offset: 0 }
}

/** All lines' runs end to end, with SEP between lines. */
export function flatten(doc: Doc): Segment[] {
  const segments: Segment[] = []
  doc.forEach((item, index) => {
    if (index > 0) segments.push({ ...PLAIN, text: SEP })
    segments.push(...item.segments)
  })
  return segments
}

/** Split flat runs back into each line's runs at every SEP. */
export function splitLines(segments: Segment[]): Segment[][] {
  const lines: Segment[][] = [[]]
  for (const segment of segments) {
    const parts = segment.text.split(SEP)
    parts.forEach((part, index) => {
      if (index > 0) lines.push([])
      if (part) lines[lines.length - 1].push({ ...segment, text: part })
    })
  }
  return lines.map((runs) => merge(runs))
}

/** What a new line gets after pressing Enter on this one: lists carry on, everything else is a paragraph. */
export function continuation(item: Line): Line {
  if (item.type === "bullet" || item.type === "number" || item.type === "todo") return line(item.type)
  return line("p")
}

/**
 * Replace flat [start, end) with text, where SEP in the text starts new lines.
 * The line the edit starts in keeps its type; lines it creates carry on as
 * Enter would. Pressing Enter at the very start of a line with text opens an
 * empty line above and leaves the line itself as it was, as in Notion.
 */
export function editDoc(doc: Doc, start: number, end: number, text: string): Doc {
  const from = locate(doc, start)
  const to = locate(doc, end)
  const added = text.split(SEP).length - 1
  const runs = splitLines(replaceRange(flatten(doc), start, end, text))

  const first = doc[from.line]
  const openingAbove =
    text === SEP && start === end && from.offset === 0 && lineText(first).length > 0

  const result: Doc = []
  runs.forEach((segments, index) => {
    let shape: Line
    if (index < from.line) shape = doc[index]
    else if (index === from.line) shape = openingAbove ? continuation(first) : first
    else if (index <= from.line + added) shape = openingAbove && index === from.line + 1 ? first : continuation(first)
    else shape = doc[index - added + (to.line - from.line)]
    result.push({ type: shape.type, checked: shape.checked, segments })
  })
  return result
}

export function setType(doc: Doc, index: number, type: LineType): Doc {
  return doc.map((item, at) => (at === index ? { ...item, type, checked: type === "todo" ? item.checked : false } : item))
}

/** Change every line a selection touches, as Notion's "Turn into" does. */
export function setTypes(doc: Doc, { start, end }: Offsets, type: LineType): Doc {
  const first = locate(doc, Math.min(start, end)).line
  const last = locate(doc, Math.max(start, end)).line
  return doc.map((item, index) =>
    index >= first && index <= last ? { ...item, type, checked: type === "todo" ? item.checked : false } : item
  )
}

/** The type every line in a selection shares, or null when they differ. */
export function sharedType(doc: Doc, { start, end }: Offsets): LineType | null {
  const first = locate(doc, Math.min(start, end)).line
  const last = locate(doc, Math.max(start, end)).line
  const kinds = new Set(doc.slice(first, last + 1).map((item) => item.type))
  return kinds.size === 1 ? [...kinds][0] : null
}

/** The lines a selection covers, with their types and formatting: what a drag within the card moves. */
export function sliceDoc(doc: Doc, { start, end }: Offsets): Line[] {
  const from = locate(doc, Math.min(start, end))
  const to = locate(doc, Math.max(start, end))
  const lines: Line[] = []
  for (let index = from.line; index <= to.line; index++) {
    const item = doc[index]
    const length = lineText(item).length
    const head = index === from.line ? from.offset : 0
    const tail = index === to.line ? to.offset : length
    const segments = replaceRange(replaceRange(item.segments, tail, length, ""), 0, head, "")
    lines.push({ ...item, segments })
  }
  return lines
}

/**
 * Put pasted or dropped lines in place of [start, end). The first pasted line
 * joins the text before the caret and the last joins the text after it. A
 * pasted heading or list item keeps its type when it lands on an empty
 * paragraph or starts a line of its own; otherwise the line keeps its type, so
 * pasting a few words into a heading doesn't undo the heading.
 */
export function insertLines(doc: Doc, start: number, end: number, lines: Line[]): { doc: Doc; caret: number } {
  if (lines.length === 0) return { doc: editDoc(doc, start, end, ""), caret: start }
  const cleared = editDoc(doc, start, end, "")
  const at = locate(cleared, start)
  const here = cleared[at.line]
  const length = lineText(here).length
  const before = replaceRange(here.segments, at.offset, length, "")
  const after = replaceRange(here.segments, 0, at.offset, "")
  const inserted = lines.reduce((total, item) => total + lineText(item).length, 0) + lines.length - 1

  // Whole blocks (a heading, a list item, several lines) dropped at either end
  // of a line with text go in as lines of their own, as in Notion, rather than
  // being joined onto that line.
  const blocks = lines[0].type !== "p" || lines.length > 1
  if (blocks && length > 0 && (at.offset === length || at.offset === 0)) {
    const after = at.offset === length
    const index = after ? at.line + 1 : at.line
    const next = [...cleared.slice(0, index), ...lines, ...cleared.slice(index)]
    return { doc: next, caret: after ? start + 1 + inserted : start + inserted }
  }

  const placed: Line[] = lines.map((item) => ({ ...item, segments: [...item.segments] }))
  const head = placed[0]
  const takesPasted = head.type !== "p" && at.offset === 0 && (here.type === "p" || length === 0)
  placed[0] = {
    type: takesPasted ? head.type : here.type,
    checked: takesPasted ? head.checked : here.checked,
    segments: merge([...before, ...head.segments]),
  }
  const tail = placed[placed.length - 1]
  placed[placed.length - 1] = { ...tail, segments: merge([...tail.segments, ...after]) }

  const next = [...cleared.slice(0, at.line), ...placed, ...cleared.slice(at.line + 1)]
  return { doc: next, caret: start + inserted }
}

export function toggleChecked(doc: Doc, index: number): Doc {
  return doc.map((item, at) => (at === index && item.type === "todo" ? { ...item, checked: !item.checked } : item))
}

/**
 * Notion's markdown shortcuts, typed at the start of a line and followed by a
 * space: `#`, `##` and `###` for headings, `-`, `*` or `+` for a bullet, `1.`
 * for a numbered item, and `[]` for a to-do.
 */
export function shortcutFor(prefix: string): LineType | null {
  switch (prefix) {
    case "#":
      return "h1"
    case "##":
      return "h2"
    case "###":
      return "h3"
    case "-":
    case "*":
    case "+":
      return "bullet"
    case "[]":
    case "[ ]":
      return "todo"
    default:
      return /^\d+[.)]$/.test(prefix) ? "number" : null
  }
}

/** The number a numbered item shows: its place in the run of numbered items it belongs to. */
export function numberFor(doc: Doc, index: number): number {
  let count = 0
  for (let at = index; at >= 0 && doc[at].type === "number"; at--) count += 1
  return count
}

/** Each line's share of a flat selection, skipping lines it only touches at a break. */
export function portions(doc: Doc, { start, end }: Offsets): { line: number; start: number; end: number }[] {
  const starts = lineStarts(doc)
  const result: { line: number; start: number; end: number }[] = []
  doc.forEach((item, index) => {
    const lineStart = starts[index]
    const lineEnd = lineStart + lineText(item).length
    const from = Math.max(start, lineStart)
    const to = Math.min(end, lineEnd)
    if (from < to) result.push({ line: index, start: from - lineStart, end: to - lineStart })
  })
  return result
}

/** Apply a formatting edit to every line a selection covers. */
export function formatRange(
  doc: Doc,
  selection: Offsets,
  edit: (segments: Segment[], start: number, end: number) => Segment[]
): Doc {
  const parts = new Map(portions(doc, selection).map((part) => [part.line, part]))
  return doc.map((item, index) => {
    const part = parts.get(index)
    return part ? { ...item, segments: edit(item.segments, part.start, part.end) } : item
  })
}

/** Whether every selected character has a mark, across lines. */
export function docHasMark(doc: Doc, selection: Offsets, mark: Mark): boolean {
  const parts = portions(doc, selection)
  return parts.length > 0 && parts.every((part) => hasMark(doc[part.line].segments, part.start, part.end, mark))
}

/** A colour or link shared by everything selected, across lines. */
export function docSharedValue<K extends "colour" | "href">(doc: Doc, selection: Offsets, key: K) {
  const values = portions(doc, selection).map((part) => sharedValue(doc[part.line].segments, part.start, part.end, key))
  return values.length > 0 && values.every((value) => value === values[0]) ? values[0] : undefined
}

/** The words alone, one line per line, for the row's title so it reads and searches well. */
export function docPlainText(doc: Doc): string {
  return doc.map(lineText).join("\n")
}

export function isEmpty(doc: Doc): boolean {
  return doc.length === 1 && doc[0].type === "p" && lineText(doc[0]) === ""
}

type StoredLine = { t?: string; c?: 1; r?: unknown }

/** The document as JSON for the row's Content property. Runs use the shared text-editor encoding. */
export function toStoredDoc(doc: Doc): string {
  const lines = doc.map((item) => {
    const stored: StoredLine = { t: item.type, r: (JSON.parse(toStored(item.segments)) as { r: unknown }).r }
    if (item.checked) stored.c = 1
    return stored
  })
  return JSON.stringify({ v: 1, lines })
}

/** Read Content back. Anything unreadable is null, so the caller can fall back to the plain text. */
export function fromStoredDoc(value: unknown): Doc | null {
  if (typeof value !== "string" || !value.trim()) return null
  let parsed: { v?: unknown; lines?: unknown }
  try {
    parsed = JSON.parse(value)
  } catch {
    return null
  }
  if (parsed?.v !== 1 || !Array.isArray(parsed.lines) || parsed.lines.length === 0) return null
  const doc: Doc = []
  for (const raw of parsed.lines as StoredLine[]) {
    const segments = fromStored(JSON.stringify({ v: 1, r: raw?.r ?? [] }))
    if (!segments) return null
    const type = LINE_TYPES.includes(raw.t as LineType) ? (raw.t as LineType) : "p"
    doc.push({ type, checked: type === "todo" && raw.c === 1, segments })
  }
  return doc
}

/** Plain text as paragraphs, for a row whose Content is missing or unreadable. */
export function fromPlainDoc(text: string): Doc {
  const lines = text.split(/\r?\n/)
  return lines.length ? lines.map((words) => line("p", words)) : emptyDoc()
}

export function sameDoc(a: Doc, b: Doc): boolean {
  return toStoredDoc(a) === toStoredDoc(b)
}
