/**
 * Which characters of a line of writing are words and which are marks: the
 * `#` of a heading, the stars round bold words, a link's address, the tags
 * Notion's own blocks arrive as. The writing surface draws the marks quietly
 * so the words stand forward. Nothing is hidden or moved: the parts of a line,
 * joined, are always the line exactly.
 */

export type Part = { text: string; quiet: boolean }

/** What a line may open with: its indent, then a heading, quote, to-do, bullet or number. */
const OPENING = /^(\t*)(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+\. )?/

/**
 * Marks inside a line, in the order they are tried:
 * 1. one of Notion's tags, opening or closing;
 * 2. a link or picture: its brackets and its address are marks, its words are not;
 * 3. the stars, tildes and backticks round styled words;
 * 4. a setting in braces after a block, such as {toggle="true"}.
 */
const INSIDE =
  /(<\/?[a-z][a-z0-9_-]*(?:\s[^<>\n]*)?\/?>)|(!?\[)([^\]\n]*)(\]\([^)\n]*\))|(\*\*|~~|`+|\*)|(\{[a-z-]+="[^"\n]*"(?:\s[a-z-]+="[^"\n]*")*\})/g

export function lineParts(line: string): Part[] {
  const parts: Part[] = []
  const add = (text: string, quiet: boolean) => {
    if (!text) return
    const last = parts[parts.length - 1]
    if (last && last.quiet === quiet) last.text += text
    else parts.push({ text, quiet })
  }

  const opening = OPENING.exec(line)
  const indent = opening?.[1] ?? ""
  const marker = opening?.[2] ?? ""
  add(indent, false)
  add(marker, true)

  const rest = line.slice(indent.length + marker.length)
  let at = 0
  for (const found of rest.matchAll(INSIDE)) {
    const from = found.index ?? 0
    add(rest.slice(at, from), false)
    if (found[2] !== undefined) {
      add(found[2], true)
      add(found[3] ?? "", false)
      add(found[4] ?? "", true)
    } else {
      add(found[0], true)
    }
    at = from + found[0].length
  }
  add(rest.slice(at), false)
  return parts
}

/** Which line of the writing the caret is on, counting from nought. */
export function lineAt(text: string, caret: number): number {
  let line = 0
  const end = Math.min(caret, text.length)
  for (let i = 0; i < end; i++) if (text.charCodeAt(i) === 10) line++
  return line
}
