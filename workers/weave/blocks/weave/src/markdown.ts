/**
 * A small reading of Markdown, enough to show a piece as it will read:
 * headings, paragraphs, lists, quotes, rules, code, and within a line bold,
 * italic, code and links. It gives back plain data, never HTML, so nothing
 * typed can run as code. No React and no SDK.
 */

export type Inline =
  | { type: "text"; text: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: Inline[] }

export type Block =
  | { type: "heading"; level: 1 | 2 | 3; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "quote"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "rule" }

const INLINE = /(`[^`\n]+`)|(\*\*[^\n]+?\*\*)|(__[^\n]+?__)|(\*[^*\n]+?\*)|(\b_[^_\n]+?_\b)|(\[[^\]\n]+\]\([^)\s]+\))/

export function inline(text: string): Inline[] {
  const out: Inline[] = []
  let rest = text
  while (rest) {
    const found = INLINE.exec(rest)
    if (!found) {
      out.push({ type: "text", text: rest })
      break
    }
    if (found.index > 0) out.push({ type: "text", text: rest.slice(0, found.index) })
    const hit = found[0]
    if (found[1]) out.push({ type: "code", text: hit.slice(1, -1) })
    else if (found[2] || found[3]) out.push({ type: "strong", children: inline(hit.slice(2, -2)) })
    else if (found[4] || found[5]) out.push({ type: "em", children: inline(hit.slice(1, -1)) })
    else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(hit)
      if (link) out.push({ type: "link", href: link[2], children: inline(link[1]) })
    }
    rest = rest.slice(found.index + hit.length)
  }
  return out
}

const BULLET = /^\s*[-*+]\s+(.*)$/
const NUMBER = /^\s*\d+[.)]\s+(.*)$/

export function blocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n")
  const out: Block[] = []
  let at = 0
  while (at < lines.length) {
    const line = lines[at]
    if (!line.trim()) {
      at += 1
      continue
    }
    if (/^```/.test(line)) {
      const code: string[] = []
      at += 1
      while (at < lines.length && !/^```/.test(lines[at])) code.push(lines[at++])
      at += 1
      out.push({ type: "code", text: code.join("\n") })
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      out.push({ type: "heading", level: Math.min(3, heading[1].length) as 1 | 2 | 3, children: inline(heading[2].replace(/\s+#+\s*$/, "")) })
      at += 1
      continue
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push({ type: "rule" })
      at += 1
      continue
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = []
      while (at < lines.length && /^\s*>/.test(lines[at])) quote.push(lines[at++].replace(/^\s*>\s?/, ""))
      out.push({ type: "quote", children: inline(quote.join(" ")) })
      continue
    }
    const list = BULLET.test(line) ? BULLET : NUMBER.test(line) ? NUMBER : undefined
    if (list) {
      const items: Inline[][] = []
      while (at < lines.length && list.test(lines[at])) items.push(inline((list.exec(lines[at++]) as RegExpExecArray)[1]))
      out.push({ type: "list", ordered: list === NUMBER, items })
      continue
    }
    const paragraph: string[] = []
    while (at < lines.length && lines[at].trim() && !/^(#{1,6}\s|```|\s*>)/.test(lines[at]) && !BULLET.test(lines[at]) && !NUMBER.test(lines[at])) paragraph.push(lines[at++].trim())
    out.push({ type: "paragraph", children: inline(paragraph.join(" ")) })
  }
  return out
}
