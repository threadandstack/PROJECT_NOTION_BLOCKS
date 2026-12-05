import type { Row, RowFile, RowValue } from "./rows.ts"

/**
 * A photo gallery read from a database: each row is a photo (or several, if
 * its Photo property holds more than one image), with a name, tags, a date and
 * a description that the gallery overlays on the image.
 *
 * The gallery's own settings (layout, which photos to show) live in a second
 * database, one row per gallery block, found by the block's ID, as the Bright
 * up callout does.
 */

export const PHOTOS_KEY = "photos"
export const GALLERIES_KEY = "galleries"

export type Photo = {
  /** Unique within the gallery: the row ID, plus the file's place in the row. */
  id: string
  rowId: string
  fileIndex: number
  name: string
  url: string
  /** Notion-hosted links are signed and expire; external links need a grant to load. */
  hosted: boolean
  tags: string[]
  /** YYYY-MM-DD, or empty. */
  date: string
  description: string
}

export type Layout = "masonry" | "slideshow"

export const LAYOUTS: { value: Layout; label: string }[] = [
  { value: "masonry", label: "Masonry" },
  { value: "slideshow", label: "Slideshow" },
]

export type Settings = {
  layout: Layout
  /** Show only photos with one of these tags. Empty shows every photo. */
  tags: string[]
}

export const DEFAULT_SETTINGS: Settings = { layout: "masonry", tags: [] }

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "avif", "svg", "bmp"]

/**
 * Whether a file looks like an image a browser can show. Notion keeps the
 * original filename, so its extension is the best guide; a file with none
 * (often an external link) is tried, and dropped later if it fails to load.
 */
export function isImageFile(file: Pick<RowFile, "name" | "url">): boolean {
  const fromName = extensionOf(file.name)
  const ext = fromName || extensionOf(pathOf(file.url))
  return !ext || IMAGE_EXTENSIONS.includes(ext)
}

function pathOf(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname)
  } catch {
    return url
  }
}

function extensionOf(name: string): string {
  const match = /\.([a-z0-9]{2,5})$/i.exec(name.trim())
  return match ? match[1].toLowerCase() : ""
}

function asText(value: RowValue): string {
  return typeof value === "string" ? value : ""
}

function asList(value: RowValue): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? (value as string[]) : []
}

function asFiles(value: RowValue): RowFile[] {
  return Array.isArray(value) ? (value as unknown[]).filter((item): item is RowFile => typeof item === "object" && item !== null && "url" in item) : []
}

function asDate(value: RowValue): string {
  return value && typeof value === "object" && "start_date" in value ? value.start_date : ""
}

/** Every image in the rows, newest first; undated photos keep the database's order after them. */
export function toPhotos(rows: Pick<Row, "id" | "propertiesByKey">[]): Photo[] {
  const photos = rows.flatMap((row) => {
    const values = row.propertiesByKey
    return asFiles(values.photo)
      .map((file, fileIndex) => ({ file, fileIndex }))
      .filter(({ file }) => isImageFile(file))
      .map(({ file, fileIndex }) => ({
        id: `${row.id}:${fileIndex}`,
        rowId: row.id,
        fileIndex,
        name: asText(values.name).trim(),
        url: file.url,
        hosted: file.hosted,
        tags: asList(values.tags),
        date: asDate(values.date),
        description: asText(values.description).trim(),
      }))
  })
  return photos
    .map((photo, order) => ({ photo, order }))
    .sort((a, b) => {
      if (a.photo.date && b.photo.date && a.photo.date !== b.photo.date) return a.photo.date < b.photo.date ? 1 : -1
      if (a.photo.date && !b.photo.date) return -1
      if (!a.photo.date && b.photo.date) return 1
      return a.order - b.order
    })
    .map(({ photo }) => photo)
}

/** Every tag used, in first-seen order, for the settings menu. */
export function tagsOf(photos: Photo[]): string[] {
  const seen = new Map<string, string>()
  for (const photo of photos) for (const tag of photo.tags) if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag)
  return [...seen.values()]
}

/** The photos the gallery shows: all of them, or those with any chosen tag. */
export function visiblePhotos(photos: Photo[], tags: string[]): Photo[] {
  if (tags.length === 0) return photos
  const wanted = new Set(tags.map((tag) => tag.toLowerCase()))
  return photos.filter((photo) => photo.tags.some((tag) => wanted.has(tag.toLowerCase())))
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function formatDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return ""
  const month = MONTHS[Number(match[2]) - 1]
  return month ? `${Number(match[3])} ${month} ${match[1]}` : ""
}

// ── Masonry ─────────────────────────────────────────────────────────────────

/** How many columns fit: one per ~240px, between one and five. */
export function columnCount(width: number, target = 240): number {
  if (!Number.isFinite(width) || width <= 0) return 1
  return Math.max(1, Math.min(5, Math.round(width / target)))
}

/**
 * Deal photos into columns, each to the column that is currently shortest, so
 * the bottoms stay even. Heights are in column widths: a photo's height over its
 * width (its ratio), plus the gap between photos. Unknown ratios count as 3:4.
 * Returns each column's photo indexes, in order.
 */
export function masonry(ratios: (number | undefined)[], columns: number, gap = 0): number[][] {
  const count = Math.max(1, Math.floor(columns))
  const result: number[][] = Array.from({ length: count }, () => [])
  const heights = new Array<number>(count).fill(0)
  ratios.forEach((ratio, index) => {
    let shortest = 0
    for (let column = 1; column < count; column++) if (heights[column] < heights[shortest] - 1e-9) shortest = column
    result[shortest].push(index)
    heights[shortest] += (ratio && ratio > 0 ? ratio : 0.75) + gap
  })
  return result
}

/** Step through the photos without falling off either end. */
export function wrapIndex(index: number, length: number): number {
  if (length <= 0) return 0
  return ((index % length) + length) % length
}

// ── Settings ────────────────────────────────────────────────────────────────

export function readSettings(value: unknown): Settings {
  if (typeof value !== "string" || !value.trim().startsWith("{")) return DEFAULT_SETTINGS
  try {
    const parsed = JSON.parse(value) as { v?: unknown; layout?: unknown; tags?: unknown }
    if (parsed.v !== 1) return DEFAULT_SETTINGS
    return {
      layout: LAYOUTS.some((option) => option.value === parsed.layout) ? (parsed.layout as Layout) : DEFAULT_SETTINGS.layout,
      tags: Array.isArray(parsed.tags) ? parsed.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "") : [],
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function writeSettings(settings: Settings): string {
  return JSON.stringify({ v: 1, layout: settings.layout, ...(settings.tags.length ? { tags: settings.tags } : {}) })
}

export function sameSettings(a: Settings, b: Settings): boolean {
  return a.layout === b.layout && a.tags.length === b.tags.length && a.tags.every((tag, index) => tag === b.tags[index])
}
