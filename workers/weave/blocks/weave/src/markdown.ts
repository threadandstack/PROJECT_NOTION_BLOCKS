/**
 * A reading of Markdown as Notion writes it, enough to show a piece as it
 * will read. Besides the usual headings, lists, quotes, rules and code, that
 * means Notion's own blocks: callouts, columns, toggles, tables, to-dos,
 * pictures, and the things that only show in Notion (a database, a file).
 *
 * Two of Notion's habits differ from ordinary Markdown: every line is a block
 * of its own (one Enter starts a new paragraph), and a block's children are
 * the lines beneath it that start one tab further in.
 *
 * It gives back plain data, never HTML, so nothing typed can run as code. A
 * tag this file doesn't know stays as the text it is. No React and no SDK.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "strike"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: Inline[] }
  /** A word or two in one of Notion's colours. */
  | { type: "colour"; colour: string; children: Inline[] }
  /** A page, person or date mentioned by name. */
  | { type: "mention"; text: string }
  | { type: "break" }

export type ListKind = "bullet" | "number" | "todo"

export type Item = { children: Inline[]; checked?: boolean; blocks: Block[] }

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; kind: ListKind; items: Item[] }
  | { type: "quote"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "rule" }
  | { type: "callout"; icon: string; blocks: Block[] }
  | { type: "columns"; columns: Block[][] }
  | { type: "toggle"; summary: Inline[]; blocks: Block[] }
  | { type: "table"; header: boolean; rows: Inline[][][] }
  | { type: "picture"; caption: string }
  /** Something that only shows in Notion: a database, a file, a video. */
  | { type: "elsewhere"; what: string; name: string }

// ── Within a line ───────────────────────────────────────────────────────────

const INLINE = new RegExp(
  [
    /(?<escape>\\[\\`*_{}[\]()#+\-.!|<>~$])/,
    /(?<code>`[^`\n]+`)/,
    /(?<br><br\s*\/?>)/,
    /(?<span><span\b[^>]*>.*?<\/span>)/,
    /(?<mention><mention-[a-z]+\b[^>]*?(?:\/>|>.*?<\/mention-[a-z]+>))/,
    /(?<strong>\*\*[^\n]+?\*\*|__[^\n]+?__)/,
    /(?<strike>~~[^\n]+?~~)/,
    /(?<em>\*[^*\n]+?\*|\b_[^_\n]+?_\b)/,
    /(?<link>\[[^\]\n]+\]\([^)\s]+\))/,
  ]
    .map((part) => part.source)
    .join("|"),
)

const attribute = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]

function push(out: Inline[], part: Inline) {
  const last = out[out.length - 1]
  if (part.type === "text" && last?.type === "text") last.text += part.text
  else out.push(part)
}

export function inline(text: string): Inline[] {
  const out: Inline[] = []
  let rest = text
  while (rest) {
    const found = INLINE.exec(rest)
    if (!found?.groups) {
      push(out, { type: "text", text: rest })
      break
    }
    if (found.index > 0) push(out, { type: "text", text: rest.slice(0, found.index) })
    const hit = found[0]
    const is = found.groups
    if (is.escape) push(out, { type: "text", text: hit.slice(1) })
    else if (is.code) out.push({ type: "code", text: hit.slice(1, -1) })
    else if (is.br) out.push({ type: "break" })
    else if (is.span) {
      const open = hit.slice(0, hit.indexOf(">") + 1)
      const children = inline(hit.slice(open.length, -"</span>".length))
      const colour = attribute(open, "color")
      if (colour) out.push({ type: "colour", colour: colour.replace(/_bg$/, ""), children })
      else for (const child of children) push(out, child)
    } else if (is.mention) {
      const open = hit.slice(0, hit.indexOf(">") + 1)
      const inner = hit.endsWith("/>") ? "" : hit.slice(open.length, hit.lastIndexOf("</"))
      const name = inner.trim() || attribute(open, "start") || ""
      if (name) out.push({ type: "mention", text: name })
    } else if (is.strong) out.push({ type: "strong", children: inline(hit.slice(2, -2)) })
    else if (is.strike) out.push({ type: "strike", children: inline(hit.slice(2, -2)) })
    else if (is.em) out.push({ type: "em", children: inline(hit.slice(1, -1)) })
    else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(hit)
      if (link) out.push({ type: "link", href: link[2], children: inline(link[1]) })
    }
    rest = rest.slice(found.index + hit.length)
  }
  return out
}

// ── Line by line ────────────────────────────────────────────────────────────

const TODO = /^[-*+]\s+\[( |x|X)\]\s+(.*)$/
const BULLET = /^[-*+]\s+(.*)$/
const NUMBER = /^\d+[.)]\s+(.*)$/
const PICTURE = /^!\[([^\]]*)\]\([^)]*\)$/
/** Notion writes a setting or two after some lines: `{toggle="true"}`, `{color="blue"}`. */
const SETTINGS = /\s*\{[a-z-]+="[^"]*"(?:\s+[a-z-]+="[^"]*")*\}\s*$/

/** The blocks that only show in Notion, and what to call each. */
const ELSEWHERE: Record<string, string> = {
  database: "Database",
  page: "Page",
  video: "Video",
  audio: "Audio",
  file: "File",
  pdf: "PDF",
  embed: "Embed",
  bookmark: "Bookmark",
  synced_block: "Synced block",
  unknown: "Block",
}

/** Blocks with nothing to read: an empty line, a contents list. */
const SILENT = /^<(?:empty-block|table_of_contents|breadcrumb)\b[^>]*\/?>$/

const indented = (line: string) => line.startsWith("\t")
const dedent = (lines: string[]) => lines.map((line) => (indented(line) ? line.slice(1) : line))

/** The lines from `at` that sit one tab further in: a block's children. */
function childrenFrom(lines: string[], at: number): string[] {
  let end = at
  while (end < lines.length && (indented(lines[end]) || (!lines[end].trim() && end + 1 < lines.length && indented(lines[end + 1])))) end += 1
  return lines.slice(at, end)
}

/** Where the tag opened on line `at` closes, minding the same tag opened again inside it. */
function closing(lines: string[], at: number, tag: string): number {
  const open = new RegExp(`^<${tag}\\b[^>]*>$`)
  const close = `</${tag}>`
  let depth = 0
  for (let line = at; line < lines.length; line += 1) {
    const here = lines[line].trim()
    if (here === close) {
      depth -= 1
      if (depth === 0) return line
    } else if (open.test(here) && !here.endsWith("/>")) depth += 1
  }
  return -1
}

function tableOf(lines: string[], header: boolean): Block {
  const rows: Inline[][][] = []
  for (const line of lines) {
    const here = line.trim()
    if (here === "<tr>") rows.push([])
    const cell = /^<td\b[^>]*>(.*)<\/td>$/.exec(here)
    if (cell && rows.length > 0) rows[rows.length - 1].push(inline(cell[1]))
  }
  return { type: "table", header, rows }
}

export function blocks(markdown: string): Block[] {
  return read(markdown.replace(/\r\n?/g, "\n").split("\n"))
}

function read(lines: string[]): Block[] {
  const out: Block[] = []
  let at = 0
  while (at < lines.length) {
    const line = lines[at]
    const here = line.trim()
    if (!here || SILENT.test(here)) {
      at += 1
      continue
    }

    // A line further in than anything above it: read it, and what sits with it, as it stands.
    if (indented(line)) {
      const stray = childrenFrom(lines, at)
      at += stray.length
      out.push(...read(dedent(stray)))
      continue
    }

    if (/^```/.test(here)) {
      const code: string[] = []
      at += 1
      while (at < lines.length && !/^\s*```/.test(lines[at])) code.push(lines[at++])
      at += 1
      out.push({ type: "code", text: dedent(code).join("\n") })
      continue
    }

    // Notion's own blocks that hold other blocks.
    const holder = /^<(callout|columns|details|table)\b([^>]*)>$/.exec(here)
    const end = holder ? closing(lines, at, holder[1]) : -1
    if (holder && end > at) {
      const inside = dedent(lines.slice(at + 1, end))
      at = end + 1
      if (holder[1] === "callout") {
        const icon = attribute(holder[2], "icon") ?? ""
        // A custom emoji is an address, not a character: it can't be drawn here.
        out.push({ type: "callout", icon: icon.includes("://") ? "" : icon, blocks: read(inside) })
      } else if (holder[1] === "columns") {
        const columns: Block[][] = []
        for (let row = 0; row < inside.length; row += 1) {
          if (!/^<column\b[^>]*>$/.test(inside[row].trim())) continue
          const shut = closing(inside, row, "column")
          if (shut < 0) break
          columns.push(read(dedent(inside.slice(row + 1, shut))))
          row = shut
        }
        out.push({ type: "columns", columns })
      } else if (holder[1] === "details") {
        const first = /^<summary>(.*)<\/summary>$/.exec(inside[0]?.trim() ?? "")
        out.push({ type: "toggle", summary: inline(first ? first[1] : "More"), blocks: read(first ? inside.slice(1) : inside) })
      } else out.push(tableOf(inside, attribute(holder[2], "header-row") === "true"))
      continue
    }

    const picture = PICTURE.exec(here)
    if (picture) {
      out.push({ type: "picture", caption: picture[1].trim() })
      at += 1
      continue
    }

    const whole = /^<([a-z_]+)\b[^>]*?(?:\/>|>(.*)<\/\1>)$/.exec(here)
    if (whole && ELSEWHERE[whole[1]]) {
      out.push({ type: "elsewhere", what: ELSEWHERE[whole[1]], name: (whole[2] ?? "").trim() })
      at += 1
      continue
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(here)
    if (heading) {
      out.push({ type: "heading", level: Math.min(3, heading[1].length) as 1 | 2 | 3, children: inline(heading[2].replace(SETTINGS, "").replace(/\s+#+\s*$/, "")) })
      at += 1
      // A toggle heading's contents read on beneath it.
      const under = childrenFrom(lines, at)
      at += under.length
      out.push(...read(dedent(under)))
      continue
    }

    if (/^([-*_])(\s*\1){2,}$/.test(here)) {
      out.push({ type: "rule" })
      at += 1
      continue
    }

    if (here.startsWith(">")) {
      const quote: Inline[] = []
      while (at < lines.length && lines[at].trim().startsWith(">")) {
        if (quote.length > 0) quote.push({ type: "break" })
        quote.push(...inline(lines[at++].trim().replace(/^>\s?/, "")))
      }
      out.push({ type: "quote", children: quote })
      continue
    }

    const kindOf = (text: string): ListKind | undefined => (TODO.test(text) ? "todo" : BULLET.test(text) ? "bullet" : NUMBER.test(text) ? "number" : undefined)
    const kind = kindOf(here)
    if (kind) {
      const items: Item[] = []
      while (at < lines.length && !indented(lines[at]) && kindOf(lines[at].trim()) === kind) {
        const text = lines[at++].trim()
        const todo = TODO.exec(text)
        const words = todo ? todo[2] : ((kind === "bullet" ? BULLET : NUMBER).exec(text) as RegExpExecArray)[1]
        const under = childrenFrom(lines, at)
        at += under.length
        items.push({ children: inline(words.replace(SETTINGS, "")), ...(todo ? { checked: todo[1] !== " " } : {}), blocks: read(dedent(under)) })
      }
      // A list that begins further in than it should still reads as one.
      if (items.length === 0) {
        at += 1
        out.push({ type: "paragraph", children: inline(here) })
        continue
      }
      out.push({ type: "list", ordered: kind === "number", kind, items })
      continue
    }

    out.push({ type: "paragraph", children: inline(here.replace(SETTINGS, "")) })
    at += 1
    // Anything tucked under a paragraph reads on beneath it.
    const under = childrenFrom(lines, at)
    at += under.length
    out.push(...read(dedent(under)))
  }
  return out
}

/** Whether a piece of writing holds Notion's own blocks, which read as tags until they are drawn. */
export const hasNotionBlocks = (markdown: string) => /^\s*<(?:callout|columns|details|table|database|page|video|audio|file|pdf|embed)\b/m.test(markdown)
