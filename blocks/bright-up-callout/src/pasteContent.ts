import { line, type Line, type LineType } from "./doc.ts"
import { merge, PLAIN, type Segment } from "./richText.ts"

/**
 * Turn pasted or dropped content into the card's lines. Notion puts copied
 * blocks on the clipboard twice: as HTML (headings, lists, to-dos, bold,
 * links) and as Markdown-style plain text ("## Title", "- item", "- [ ] task").
 * Either is read, HTML first. Colours and highlights from the source are left
 * behind so everything takes the card's own colours; bold, italic, underline,
 * strikethrough, code and links come across.
 *
 * The HTML reader walks a minimal node shape rather than the browser's DOM
 * types, so it can be tested with `node --test` on small hand-built trees.
 */

export type PasteNode = {
  nodeType: number
  nodeName: string
  nodeValue: string | null
  childNodes: ArrayLike<PasteNode>
  getAttribute?: (name: string) => string | null
}

const TEXT = 3
const ELEMENT = 1

type Style = Omit<Segment, "text">

const SKIP = new Set(["HEAD", "STYLE", "SCRIPT", "META", "TITLE", "TEMPLATE", "NOSCRIPT", "svg", "SVG"])
const BLOCKS = new Set([
  "P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE", "PRE",
  "UL", "OL", "TABLE", "TR", "SECTION", "ARTICLE", "HEADER", "FOOTER", "FIGURE", "DETAILS", "SUMMARY", "HR",
])

function attr(node: PasteNode, name: string): string {
  return node.getAttribute?.(name) ?? ""
}

/** Marks an element adds, from its tag or its inline style (Notion and Google Docs use both). */
function styleOf(node: PasteNode, style: Style): Style {
  const next = { ...style }
  const tag = node.nodeName.toUpperCase()
  if (tag === "B" || tag === "STRONG") next.bold = true
  if (tag === "I" || tag === "EM") next.italic = true
  if (tag === "U" || tag === "INS") next.underline = true
  if (tag === "S" || tag === "STRIKE" || tag === "DEL") next.strikethrough = true
  if (tag === "CODE" || tag === "KBD" || tag === "SAMP") next.code = true
  if (tag === "A") {
    const href = attr(node, "href")
    if (/^(https?:|mailto:)/i.test(href)) next.href = href
  }
  // This card's own markup, when content is copied from one card to another.
  const classes = attr(node, "class")
  if (/\brt-bold\b/.test(classes)) next.bold = true
  if (/\brt-italic\b/.test(classes)) next.italic = true
  if (/\brt-underline\b/.test(classes)) next.underline = true
  if (/\brt-strike\b/.test(classes)) next.strikethrough = true
  if (/\brt-code\b/.test(classes)) next.code = true
  if (/\brt-link\b/.test(classes) && /^(https?:|mailto:)/i.test(attr(node, "title"))) next.href = attr(node, "title")
  const css = attr(node, "style").toLowerCase()
  const weight = /font-weight:\s*(\w+)/.exec(css)?.[1]
  if (weight === "bold" || weight === "bolder" || Number(weight) >= 600) next.bold = true
  if (weight === "normal" || (weight && Number(weight) < 600 && Number(weight) > 0)) next.bold = false
  if (/font-style:\s*italic/.test(css)) next.italic = true
  if (/text-decoration[^;]*underline/.test(css)) next.underline = true
  if (/text-decoration[^;]*line-through/.test(css)) next.strikethrough = true
  return next
}

function isTodo(node: PasteNode): { todo: boolean; checked: boolean } {
  // A checkbox input, or Notion's own markup (`checkbox checkbox-on`, `to-do-list`).
  let todo = /to-?do|checkbox|task-list/i.test(attr(node, "class"))
  let checked = /checkbox-on|checked|is-checked/i.test(attr(node, "class"))
  const visit = (child: PasteNode, depth: number) => {
    if (depth > 3 || child.nodeType !== ELEMENT) return
    const tag = child.nodeName.toUpperCase()
    const kind = attr(child, "class")
    if ((tag === "INPUT" && attr(child, "type").toLowerCase() === "checkbox") || /checkbox/i.test(kind)) {
      todo = true
      if (child.getAttribute?.("checked") != null || /checkbox-on|checked/i.test(kind)) {
        checked = true
      }
    }
    for (const grandchild of Array.from(child.childNodes)) visit(grandchild, depth + 1)
  }
  for (const child of Array.from(node.childNodes)) visit(child, 0)
  return { todo, checked }
}

function typeFor(node: PasteNode, list: "ul" | "ol" | null): { type: LineType; checked: boolean } {
  const tag = node.nodeName.toUpperCase()
  if (tag === "H1") return { type: "h1", checked: false }
  if (tag === "H2") return { type: "h2", checked: false }
  if (tag === "H3" || tag === "H4" || tag === "H5" || tag === "H6") return { type: "h3", checked: false }
  if (tag === "LI") {
    const todo = isTodo(node)
    if (todo.todo) return { type: "todo", checked: todo.checked }
    return { type: list === "ol" ? "number" : "bullet", checked: false }
  }
  return { type: "p", checked: false }
}

/** The lines an HTML fragment holds. Empty lines are dropped; nested lists come out flat. */
export function linesFromHtml(root: PasteNode): Line[] {
  const lines: Line[] = []
  let current: { type: LineType; checked: boolean; segments: Segment[] } | null = null

  const flush = () => {
    if (current && current.segments.some((segment) => segment.text.replace(/\n/g, "").trim())) {
      const segments = trimRuns(current.segments)
      lines.push({ type: current.type, checked: current.checked, segments: merge(segments) })
    }
    current = null
  }

  const walk = (node: PasteNode, style: Style, list: "ul" | "ol" | null, kind: { type: LineType; checked: boolean }, pre: boolean) => {
    if (node.nodeType === TEXT) {
      let text = node.nodeValue ?? ""
      if (!pre) text = text.replace(/\s+/g, " ")
      if (!text) return
      if (!current) {
        if (!text.trim()) return
        current = { ...kind, segments: [] }
      }
      current.segments.push({ ...style, text })
      return
    }
    if (node.nodeType !== ELEMENT && node.nodeType !== 9 && node.nodeType !== 11) return
    const tag = node.nodeName.toUpperCase()
    if (SKIP.has(node.nodeName) || SKIP.has(tag)) return
    if (tag === "INPUT" || tag === "IMG") return
    if (tag === "BR") {
      if (current) current.segments.push({ ...style, text: "\n" })
      return
    }

    const block = BLOCKS.has(tag)
    const nextList = tag === "UL" ? "ul" : tag === "OL" ? "ol" : list
    let nextKind = kind
    if (block) {
      flush()
      // A <div> inside a list item or heading (as Notion wraps its text) keeps that line's type.
      const own = /\bline-(p|h1|h2|h3|bullet|number|todo)\b/.exec(attr(node, "class"))
      if (own) nextKind = { type: own[1] as LineType, checked: attr(node, "data-checked") === "true" }
      else if (tag !== "UL" && tag !== "OL" && tag !== "DIV") nextKind = typeFor(node, list)
    }
    const nextStyle = styleOf(node, style)
    for (const child of Array.from(node.childNodes)) {
      walk(child, nextStyle, nextList, nextKind, pre || tag === "PRE")
    }
    if (block) flush()
  }

  walk(root, { ...PLAIN, colour: "default" }, null, { type: "p", checked: false }, false)
  flush()
  return lines
}

/** Drop spaces left at the ends of a line by the HTML's own indentation. */
function trimRuns(segments: Segment[]): Segment[] {
  const runs = segments.map((segment) => ({ ...segment }))
  while (runs.length && !runs[0].text.trimStart()) runs.shift()
  while (runs.length && !runs[runs.length - 1].text.trimEnd()) runs.pop()
  if (runs.length) {
    runs[0].text = runs[0].text.trimStart()
    runs[runs.length - 1].text = runs[runs.length - 1].text.trimEnd()
  }
  return runs
}

/** Markdown-style plain text, as Notion copies it: "# ", "- ", "1. ", "- [ ] " and "[] " start lines of that type. */
export function linesFromText(text: string): Line[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((raw) => {
      const todo = /^\s*(?:[-*+]\s+)?\[( |x|X)?\]\s+(.*)$/.exec(raw)
      if (todo) return line("todo", todo[2], (todo[1] ?? "").toLowerCase() === "x")
      const heading = /^(#{1,3})\s+(.*)$/.exec(raw)
      if (heading) return line((["h1", "h2", "h3"] as const)[heading[1].length - 1], heading[2])
      const bullet = /^\s*[-*+•]\s+(.*)$/.exec(raw)
      if (bullet) return line("bullet", bullet[1])
      const number = /^\s*\d+[.)]\s+(.*)$/.exec(raw)
      if (number) return line("number", number[1])
      return line("p", raw)
    })
}
