import type { NotionPagePropertyInputMap } from "@notionhq/custom-blocks/pages"
import { DEFAULT_COLOUR, normaliseHex } from "./cardColour.ts"
import { docPlainText, emptyDoc, fromPlainDoc, fromStoredDoc, toStoredDoc, type Doc } from "./doc.ts"
import { fromPlainText, toNotionRichText } from "./richText.ts"
import type { Row } from "./rows.ts"

/**
 * One Bright up callout, as kept in its row of the Bright up callouts database.
 * The row is found by Block ID; a block with no row yet shows an empty card in
 * the default colour, and the row is created on its first save.
 */

export const DATA_SOURCE_KEY = "brightCallouts"

export type Card = {
  row?: Row
  doc: Doc
  icon: string
  colour: string
}

export type Look = Omit<Card, "row">

/**
 * The first visible character of an icon, or "" for no icon. Emoji can be
 * several code points long (skin tones, flags, families), so this splits on
 * grapheme clusters, as the tilting callout does.
 */
export function normaliseIcon(value: unknown): string {
  if (typeof value !== "string") return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  const first = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(trimmed)[Symbol.iterator]().next()
  return first.done ? "" : first.value.segment
}

/** Whether typed text is an emoji, so the icon field doesn't take the first letter of a word. */
export function isEmoji(value: string): boolean {
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(value)
}

/**
 * Read a row. Content (JSON) is used only while its words match Text, so an
 * edit made straight in the database still shows, as plain paragraphs, rather
 * than hiding behind stale formatting.
 */
export function toCard(row: Row | undefined): Card {
  if (!row) return { doc: emptyDoc(), icon: "", colour: DEFAULT_COLOUR }
  const values = row.propertiesByKey
  const text = typeof values.text === "string" ? values.text : ""
  const stored = fromStoredDoc(values.content)
  return {
    row,
    doc: stored && docPlainText(stored) === text ? stored : fromPlainDoc(text),
    icon: normaliseIcon(values.icon),
    colour: normaliseHex(typeof values.colour === "string" ? values.colour : "") ?? DEFAULT_COLOUR,
  }
}

function plainRichText(content: string) {
  return toNotionRichText(fromPlainText(content))
}

/** The properties to write for a change. Content travels as JSON because the bridge flattens formatting. */
export function toProperties(change: Partial<Look>): NotionPagePropertyInputMap {
  const properties: NotionPagePropertyInputMap = {}
  if (change.doc) {
    properties.text = { type: "title", title: plainRichText(docPlainText(change.doc)) }
    properties.content = { type: "rich_text", rich_text: plainRichText(toStoredDoc(change.doc)) }
  }
  if (change.icon !== undefined) properties.icon = { type: "rich_text", rich_text: plainRichText(change.icon) }
  if (change.colour !== undefined) properties.colour = { type: "rich_text", rich_text: plainRichText(change.colour) }
  return properties
}

/** Whether a failed write means this viewer can't edit, rather than a passing fault. */
export function isRefusal(message: string): boolean {
  return /permission|forbidden|not allowed|unauthori[sz]ed|read.?only|access/i.test(message)
}
