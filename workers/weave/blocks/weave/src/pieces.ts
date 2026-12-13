/**
 * The page's thinking, kept free of React and the SDK so it can be tested:
 * what the three kinds of piece are, which details each has, how the library
 * is ordered, and the sums on the writing (words, reading time, and cutting
 * text to the size Notion takes).
 */

// ── Kinds ────────────────────────────────────────────────────────────────────

export type Kind = "blog" | "build" | "event"

/** How a detail is shown and written. */
export type FieldType = "status" | "select" | "multi" | "text" | "date" | "check" | "url"

export type Field = { key: string; label: string; type: FieldType; hint?: string; limit?: number }

export type KindInfo = {
  kind: Kind
  /** The data source key declared in the worker's src/index.ts. */
  source: string
  label: string
  plural: string
  /** What the line under the title is called. */
  standfirst: string
  /** The details shown beside the writing, in order. Keys are the declared property keys. */
  fields: Field[]
}

const ARTICLE_FIELDS: Field[] = [
  { key: "stage", label: "Stage", type: "select" },
  { key: "status", label: "Status", type: "status" },
  { key: "date", label: "Publication date", type: "date" },
  { key: "theme", label: "Theme", type: "select" },
  { key: "featured", label: "Featured", type: "check" },
  { key: "intro", label: "Intro", type: "text", hint: "The short line on the card.", limit: 50 },
  { key: "readingTime", label: "Reading time", type: "text" },
]

export const KINDS: Record<Kind, KindInfo> = {
  blog: { kind: "blog", source: "blogs", label: "Blog", plural: "Blogs", standfirst: "Description", fields: ARTICLE_FIELDS },
  build: {
    kind: "build",
    source: "builds",
    label: "Build",
    plural: "Builds",
    standfirst: "Description",
    fields: [
      ...ARTICLE_FIELDS,
      { key: "build", label: "Build", type: "select" },
      { key: "version", label: "Version", type: "text", hint: "For example v1.2." },
      { key: "releaseType", label: "Release", type: "select" },
      { key: "changeType", label: "Change", type: "multi" },
      { key: "changelog", label: "Changelog", type: "text", hint: "What changed, in a line or two." },
    ],
  },
  event: {
    kind: "event",
    source: "events",
    label: "Event",
    plural: "Events",
    standfirst: "Summary",
    fields: [
      { key: "status", label: "Status", type: "status" },
      { key: "date", label: "Date", type: "date" },
      { key: "format", label: "Format", type: "select" },
      { key: "role", label: "Role", type: "select" },
      { key: "topics", label: "Topics", type: "multi" },
      { key: "featured", label: "Featured", type: "check" },
      { key: "location", label: "Location", type: "text", hint: "City and country, or Online." },
      { key: "venue", label: "Venue", type: "text" },
      { key: "organiser", label: "Organiser", type: "text" },
      { key: "slug", label: "Slug", type: "text", hint: "Lowercase, with hyphens." },
      { key: "eventUrl", label: "Event page", type: "url" },
      { key: "recordingUrl", label: "Recording", type: "url" },
      { key: "slidesUrl", label: "Slides", type: "url" },
    ],
  },
}

export const KIND_ORDER: Kind[] = ["blog", "build", "event"]

// ── Where a piece is ─────────────────────────────────────────────────────────
//
// THE ORIGINAL AUTHOR'S option names. Blogs and Builds carry two columns: a
// Content Stage (the writing) and a Status (the site). Events carry Status
// only. Anything not named here counts as still being written.

export const STAGE_IDEA = "Idea"
export const STAGE_DRAFT = "Draft"
export const STAGE_PUBLISHED = "Published"
export const STAGE_ARCHIVED = "Archived"
/** Status options that mean the piece is on the site. Matched by their first word, so "Live - Double Width" counts. */
export const STATUS_LIVE = "Live"
/** What a new piece starts as, where the database has the option. */
export const NEW_STAGE = STAGE_DRAFT
export const NEW_EVENT_STATUS = "Draft"

export type Shelf = "writing" | "ideas" | "out" | "archived"

// ── Pieces ───────────────────────────────────────────────────────────────────

export type Value = string | number | boolean | string[] | null | undefined

export type PieceRow = { id: string; propertiesByKey: Record<string, Value> }

export type Piece<R extends PieceRow = PieceRow> = {
  id: string
  kind: Kind
  title: string
  standfirst: string
  status: string
  /** Blogs and Builds only. */
  stage: string
  /** A day, or an instant, as Notion stores it. */
  date?: string
  /** The writing, as Markdown. */
  draft: string
  values: Record<string, Value>
  row: R
}

const text = (value: Value): string => (typeof value === "string" ? value : "")

export function toPieces<R extends PieceRow>(kind: Kind, rows: readonly R[]): Piece<R>[] {
  return rows.map((row) => {
    const p = row.propertiesByKey
    return {
      id: row.id,
      kind,
      title: text(p.title).trim(),
      standfirst: text(p.standfirst),
      status: text(p.status),
      stage: text(p.stage),
      date: text(p.date) || undefined,
      draft: text(p.draft),
      values: p,
      row,
    }
  })
}

/** What to call a piece that has no title yet: its first words, else "Untitled". */
export function pieceName(piece: { title: string; draft: string }): string {
  if (piece.title.trim()) return piece.title.trim()
  const first = piece.draft
    .split("\n")
    .map((line) =>
      line
        .replace(/<[^>]*>/g, " ")
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/^[#>\-*\d.\s]+/, "")
        .replace(/[*_`~]+/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .find(Boolean)
  if (!first) return "Untitled"
  return first.length > 64 ? `${first.slice(0, 61).trimEnd()}…` : first
}

export const isLive = (piece: { status: string; stage: string }) => piece.status.split(/\s/)[0] === STATUS_LIVE || piece.stage === STAGE_PUBLISHED

export function shelfOf(piece: { status: string; stage: string; draft: string }): Shelf {
  if (piece.stage === STAGE_ARCHIVED) return "archived"
  if (isLive(piece)) return "out"
  // An idea with writing in it has become a draft, whatever its stage says.
  if (piece.stage === STAGE_IDEA && !piece.draft.trim()) return "ideas"
  if (!piece.stage && piece.status === "Not started" && !piece.draft.trim()) return "ideas"
  return "writing"
}

/** The one word shown for where a piece is: its stage where it has one, else its status. */
export const whereText = (piece: { status: string; stage: string }) => (isLive(piece) ? piece.status || piece.stage : piece.stage || piece.status || "No status")

export type Library<P> = { writing: P[]; ideas: P[]; out: P[]; archived: P[] }

const stamp = (date: string | undefined) => (date ? Date.parse(date.length === 10 ? `${date}T12:00:00Z` : date) : NaN)

/**
 * Sort the pieces on to their shelves. What is being written comes first,
 * the fullest drafts at the top; what is out is newest first; ideas keep the
 * order Notion gives them.
 */
export function planLibrary<P extends Piece>(pieces: readonly P[], only?: Kind): Library<P> {
  const library: Library<P> = { writing: [], ideas: [], out: [], archived: [] }
  for (const piece of pieces) if (!only || piece.kind === only) library[shelfOf(piece)].push(piece)
  const newest = (a: P, b: P) => (stamp(b.date) || 0) - (stamp(a.date) || 0)
  library.writing.sort((a, b) => countWords(b.draft) - countWords(a.draft))
  library.out.sort(newest)
  library.archived.sort(newest)
  return library
}

// ── Dates ────────────────────────────────────────────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "2026-12-18" (or an instant) as "18 Dec", with the year when it isn't this one. Empty when there is no date. */
export function dayText(date: string | undefined, now: Date): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date ?? "")
  if (!match) return ""
  const year = Number(match[1])
  const day = `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]}`
  return year === now.getFullYear() ? day : `${day} ${year}`
}

/** The day part of a date, which is what a date field takes. */
export const dayOnly = (date: string | undefined) => /^\d{4}-\d{2}-\d{2}/.exec(date ?? "")?.[0] ?? ""

// ── The writing ──────────────────────────────────────────────────────────────

/** Words in a piece of Markdown: its marks (#, *, >, links' addresses) aren't words. */
export function countWords(markdown: string): number {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~|-]+/g, " ")
  return plain.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length
}

/** Whole minutes to read so many words, never less than one. */
export function readingMinutes(words: number, speed = 230): number {
  return Math.max(1, Math.round(words / speed))
}

/** As it is written in the Reading time column. */
export const readingText = (minutes: number) => `${minutes} min read`

/** Notion takes at most this many characters in one piece of a text column, and this many pieces. */
export const ITEM_SIZE = 2000
export const ITEM_LIMIT = 100
export const DRAFT_LIMIT = ITEM_SIZE * ITEM_LIMIT

/**
 * Cut text into pieces Notion will take, without splitting a character in
 * two. The worker's src/weave-body.ts cuts the same way; a test holds the two
 * to the same answer.
 */
export function chunk(value: string, size = ITEM_SIZE): string[] {
  const pieces: string[] = []
  let at = 0
  while (at < value.length) {
    let end = Math.min(at + size, value.length)
    const last = value.charCodeAt(end - 1)
    if (end < value.length && last >= 0xd800 && last <= 0xdbff) end -= 1
    pieces.push(value.slice(at, end))
    at = end
  }
  return pieces
}

/** Whether the draft column can hold this much writing. */
export const fits = (value: string) => chunk(value).length <= ITEM_LIMIT

/** A slug from a title: lowercase, hyphens, nothing else. */
export function slugOf(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
}
