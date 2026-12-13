/**
 * Body copy for Weave. A custom page can't read or write a page's body, so
 * the Weave page keeps the writing as Markdown in a text column and asks the
 * worker to carry it to and from the body. This file is the part with no
 * Notion in it: reading what was asked, deciding whether the page may be
 * touched, and cutting text to the size Notion takes.
 */

/** The text column the writing is kept in. THE ORIGINAL AUTHOR'S: use your own column's name. */
export const DRAFT_PROPERTY = "Weave draft"

/** Notion takes at most this many characters in one piece of a text column… */
export const ITEM_SIZE = 2000
/** …and at most this many pieces in one column. */
export const ITEM_LIMIT = 100
/** So this is the longest piece of writing the column can hold. */
export const DRAFT_LIMIT = ITEM_SIZE * ITEM_LIMIT

export type Asked = { ok: true; pageId: string } | { ok: false; reason: string }

const PAGE_ID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i

/** An id with its dashes and capitals taken out, so two spellings of one id compare equal. */
export const bare = (id: string) => id.replace(/-/g, "").toLowerCase()

/** Read what the page sent: `{ pageId }`. */
export function parseRequest(rawBody: string): Asked {
  let sent: unknown
  try {
    sent = JSON.parse(rawBody)
  } catch {
    return { ok: false, reason: "The request wasn't JSON." }
  }
  const { pageId } = (sent ?? {}) as Record<string, unknown>
  if (typeof pageId !== "string" || !PAGE_ID.test(pageId)) return { ok: false, reason: "No piece was named." }
  return { ok: true, pageId: bare(pageId) }
}

/** The databases Weave may touch, from a comma-separated list of their ids (database or data source). */
export function allowedIds(list: string | undefined): string[] {
  return (list ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => PAGE_ID.test(id))
    .map(bare)
}

/**
 * Whether a page sits in one of the allowed databases. `parent` is the page's
 * parent as Notion's API gives it. With no databases listed, nothing is allowed.
 */
export function isAllowed(parent: unknown, allowed: readonly string[]): boolean {
  if (!parent || typeof parent !== "object" || allowed.length === 0) return false
  const { database_id: database, data_source_id: source } = parent as Record<string, unknown>
  return [database, source].some((id) => typeof id === "string" && allowed.includes(bare(id)))
}

/**
 * Cut text into pieces Notion will take, without ever splitting a character
 * in two (an emoji is two units long). Joined back together they are the text.
 */
export function chunk(text: string, size = ITEM_SIZE): string[] {
  const pieces: string[] = []
  let at = 0
  while (at < text.length) {
    let end = Math.min(at + size, text.length)
    // Don't end on the first half of a pair.
    const last = text.charCodeAt(end - 1)
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end -= 1
    pieces.push(text.slice(at, end))
    at = end
  }
  return pieces
}

/** Whether the column can hold this much writing. */
export const fits = (text: string) => chunk(text).length <= ITEM_LIMIT

/** Text as the API wants a text column written. */
export function toRichText(text: string): { type: "text"; text: { content: string } }[] {
  return chunk(text).map((content) => ({ type: "text" as const, text: { content } }))
}

/** A text column's pieces, as the API gives them, back as one string. */
export function fromRichText(items: readonly unknown[] | undefined): string {
  return (items ?? [])
    .map((item) => {
      const piece = item as { plain_text?: unknown; text?: { content?: unknown } } | null
      if (typeof piece?.plain_text === "string") return piece.plain_text
      return typeof piece?.text?.content === "string" ? piece.text.content : ""
    })
    .join("")
}
