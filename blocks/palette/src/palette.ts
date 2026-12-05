import type { Row as NotionDataSourcePage } from "./rows.ts"
import { normaliseHex } from "./colour.ts"

/**
 * The rows of a Colours database, read as a palette.
 *
 * One database is one palette. Each colour is a row. One extra row, whose Row
 * type is "Title", holds the palette's heading (in Name) and its settings (in
 * Notes, as JSON the block writes).
 */

export type Layout = "cards" | "strip" | "pill"

export const LAYOUTS: { value: Layout; label: string }[] = [
  { value: "cards", label: "Cards" },
  { value: "strip", label: "Strip" },
  { value: "pill", label: "Pill" },
]

/**
 * How big the palette is drawn. Large suits a page section; Small sits under
 * a small heading in a busy document.
 */
export type Size = "large" | "small"

export const SIZES: { value: Size; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "large", label: "Large" },
]

/** Where a swatch's name and hex sit inside it, across and down. */
export type AlignX = "left" | "centre" | "right"
export type AlignY = "top" | "middle" | "bottom"
export const ALIGN_X: AlignX[] = ["left", "centre", "right"]
export const ALIGN_Y: AlignY[] = ["top", "middle", "bottom"]

export type Colour = {
  row: NotionDataSourcePage
  id: string
  name: string
  /** `#RRGGBB`, or null when the row's Hex isn't a valid colour. */
  hex: string | null
  /** The Hex property as typed, so an invalid one can be shown and fixed. */
  rawHex: string
  role: string
  notes: string
  position?: number
}

/** What the block keeps in the Title row's Notes. */
export type Settings = {
  layout: Layout
  /** Large unless chosen, so palettes made before the setting look the same. */
  size: Size
  /** Show each swatch's contrast against white and black. Off unless chosen. */
  contrast: boolean
  /** Show each colour's role (Primary, Accent…) as a tag on its swatch. Off unless chosen. */
  roles: boolean
  /** Show each colour's name on its swatch. On unless turned off. */
  names: boolean
  /** Show each colour's hex code on its swatch. On unless turned off. */
  hexes: boolean
  /** Where the text sits in each swatch. Bottom left unless chosen. */
  alignX: AlignX
  alignY: AlignY
  /** The heading's formatting, as the text editor stores it. */
  heading?: string
}

export const DEFAULT_SETTINGS: Settings = { layout: "cards", size: "large", contrast: false, roles: false, names: true, hexes: true, alignX: "left", alignY: "bottom" }

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback
}

export const TITLE_ROW_TYPE = "Title"
export const COLOUR_ROW_TYPE = "Colour"

function asText(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/** Read the Title row's settings. Anything unreadable falls back to the defaults. */
export function readSettings(value: unknown): Settings | null {
  const text = asText(value).trim()
  if (!text.startsWith("{")) return null
  try {
    const parsed = JSON.parse(text) as {
      v?: unknown
      layout?: unknown
      size?: unknown
      contrast?: unknown
      roles?: unknown
      names?: unknown
      hexes?: unknown
      alignX?: unknown
      alignY?: unknown
      heading?: unknown
    }
    if (parsed.v !== 1) return null
    return {
      layout: oneOf(parsed.layout, LAYOUTS.map((option) => option.value), DEFAULT_SETTINGS.layout),
      size: oneOf(parsed.size, SIZES.map((option) => option.value), DEFAULT_SETTINGS.size),
      contrast: parsed.contrast === true,
      roles: parsed.roles === true,
      names: parsed.names !== false,
      hexes: parsed.hexes !== false,
      alignX: oneOf(parsed.alignX, ALIGN_X, DEFAULT_SETTINGS.alignX),
      alignY: oneOf(parsed.alignY, ALIGN_Y, DEFAULT_SETTINGS.alignY),
      heading: typeof parsed.heading === "string" ? parsed.heading : undefined,
    }
  } catch {
    return null
  }
}

export function writeSettings(settings: Settings): string {
  return JSON.stringify({
    v: 1,
    layout: settings.layout,
    ...(settings.size !== DEFAULT_SETTINGS.size ? { size: settings.size } : {}),
    ...(settings.contrast ? { contrast: true } : {}),
    ...(settings.roles ? { roles: true } : {}),
    ...(settings.names ? {} : { names: false }),
    ...(settings.hexes ? {} : { hexes: false }),
    ...(settings.alignX !== DEFAULT_SETTINGS.alignX ? { alignX: settings.alignX } : {}),
    ...(settings.alignY !== DEFAULT_SETTINGS.alignY ? { alignY: settings.alignY } : {}),
    ...(settings.heading ? { heading: settings.heading } : {}),
  })
}

/**
 * Whether a row holds the palette's heading rather than a colour: its Row type
 * is Title, or its Notes hold the block's settings.
 *
 * The second test matters. Notion's bridge silently drops a select value that
 * isn't already an option, so in a database with no "Title" option yet, the
 * row the block creates arrives with Row type empty.
 */
export function isTitleRow(row: NotionDataSourcePage): boolean {
  if (asText(row.propertiesByKey.kind).trim().toLowerCase() === TITLE_ROW_TYPE.toLowerCase()) return true
  return !asText(row.propertiesByKey.hex).trim() && readSettings(row.propertiesByKey.notes) !== null
}

/** The heading row: the first one marked Title, by ID so every viewer agrees. */
export function findTitleRow(rows: NotionDataSourcePage[]): NotionDataSourcePage | undefined {
  return rows.filter(isTitleRow).sort((a, b) => a.id.localeCompare(b.id))[0]
}

/**
 * Turn rows into colours, in order. Rows with no position fall to the end in a
 * stable order, as in the Steplist.
 */
export function toColours(rows: NotionDataSourcePage[]): Colour[] {
  return rows
    .filter((row) => !isTitleRow(row))
    .map((row) => {
      const rawHex = asText(row.propertiesByKey.hex).trim()
      return {
        row,
        id: row.id,
        name: asText(row.propertiesByKey.name).trim(),
        hex: normaliseHex(rawHex),
        rawHex,
        role: asText(row.propertiesByKey.role).trim(),
        notes: asText(row.propertiesByKey.notes).trim(),
        position: asNumber(row.propertiesByKey.position),
      }
    })
    .sort((a, b) => {
      const left = a.position ?? Number.POSITIVE_INFINITY
      const right = b.position ?? Number.POSITIVE_INFINITY
      if (left !== right) return left - right
      return a.id.localeCompare(b.id)
    })
}

/** The next free position, after every colour already placed. */
export function nextPosition(colours: { position?: number }[]): number {
  const positions = colours
    .map((colour) => colour.position)
    .filter((position): position is number => position !== undefined)
  return positions.length ? Math.max(...positions) + 1 : 1
}

/** What a swatch is called: its name, or its hex until someone names it. */
export function label(colour: Pick<Colour, "name" | "hex" | "rawHex">): string {
  return colour.name || colour.hex || colour.rawHex || "Untitled"
}

/** How the palette is shown: every setting except the heading. */
export type View = Omit<Settings, "heading">

export function viewOf({ heading: _heading, ...view }: Settings): View {
  return view
}

export function sameView(a: View, b: View): boolean {
  return (
    a.layout === b.layout &&
    a.size === b.size &&
    a.contrast === b.contrast &&
    a.roles === b.roles &&
    a.names === b.names &&
    a.hexes === b.hexes &&
    a.alignX === b.alignX &&
    a.alignY === b.alignY
  )
}

/**
 * The roles offered for a colour, as a design system names them. Notion can't
 * build these into the database as Select options (a block's manifest has no
 * room for them, and the bridge drops any select value that isn't already an
 * option), so Role stays text and the block offers this list instead.
 */
export const ROLES = [
  "Primary",
  "Secondary",
  "Accent",
  "Neutral",
  "Background",
  "Surface",
  "Text",
  "Border",
  "Success",
  "Warning",
  "Error",
  "Info",
] as const

/** The standard roles, then any custom ones this palette already uses, each once. */
export function roleChoices(colours: { role: string }[]): string[] {
  const choices: string[] = [...ROLES]
  const seen = new Set(choices.map((role) => role.toLowerCase()))
  for (const { role } of colours) {
    const key = role.trim().toLowerCase()
    if (key && !seen.has(key)) {
      seen.add(key)
      choices.push(role.trim())
    }
  }
  return choices
}
