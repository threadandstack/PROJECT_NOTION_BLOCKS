/**
 * Colour maths for the palette block: reading hex codes out of pasted text,
 * converting between formats, WCAG contrast, and finding the nearest named
 * colour. Everything here is pure, so it is tested directly with `node --test`.
 */

export type Rgb = { r: number; g: number; b: number }
export type Hsl = { h: number; s: number; l: number }
export type Lab = { l: number; a: number; b: number }

/** A colour found in pasted text. `name` is empty when the paste didn't give one. */
export type ParsedColour = { name: string; hex: string }

export type ParseResult = {
  colours: ParsedColour[]
  /** Things that looked like colours but weren't valid, as typed. */
  invalid: string[]
}

/** The WCAG AA threshold for body text. */
export const AA_BODY = 4.5

const HEX_DIGITS = /^[0-9a-f]+$/i

/**
 * Normalise a hex code to `#RRGGBB`, upper case. Accepts six or three digits,
 * with or without the `#`, and surrounding whitespace. Anything else is null.
 */
export function normaliseHex(input: string): string | null {
  const digits = input.trim().replace(/^#/, "")
  if (!HEX_DIGITS.test(digits)) return null
  if (digits.length === 3) {
    return `#${digits
      .split("")
      .map((digit) => digit + digit)
      .join("")
      .toUpperCase()}`
  }
  if (digits.length === 6) return `#${digits.toUpperCase()}`
  return null
}

/**
 * Turn the words in front of a hex code into a colour name.
 * `--brand-accent:` becomes "Brand accent"; `$ink =` becomes "Ink".
 */
export function cleanName(raw: string): string {
  const words = raw
    .replace(/[–—]/g, " ")
    .replace(/^[\s\-–—•*·>]+/, "")
    .replace(/^(--|\$|@)/, "")
    .replace(/[:=;,'"`(){}[\]]+/g, " ")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (!words) return ""
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** A `#` followed by letters and digits: a hex code, or something trying to be one. */
const HASH_TOKEN = /#([0-9a-z]+)\b/gi

/**
 * A bare hex code (no `#`). Six or three hex digits standing as a whole word.
 * Letter-only words such as "facade" or "bad" are hex digits too, so a bare
 * token with no digit in it only counts when it is the whole of its line.
 */
const BARE_TOKEN = /(?<![\w#])([0-9a-f]{6}|[0-9a-f]{3})(?![\w])/gi

/**
 * Pull every hex code out of pasted text, keeping any names that come with
 * them. Lines, commas and semicolons separate entries; any words in front of a
 * code on the same entry become its name.
 */
export function parsePalette(text: string): ParseResult {
  const colours: ParsedColour[] = []
  const invalid: string[] = []

  for (const entry of text.split(/[\n\r,;]+/)) {
    const line = entry.trim()
    if (!line) continue

    const hashed = [...line.matchAll(HASH_TOKEN)]
    if (hashed.length > 0) {
      let from = 0
      for (const match of hashed) {
        const start = match.index ?? 0
        const name = cleanName(line.slice(from, start))
        from = start + match[0].length
        const hex = normaliseHex(match[1])
        if (hex) colours.push({ name, hex })
        else invalid.push(match[0])
      }
      continue
    }

    const bare = [...line.matchAll(BARE_TOKEN)]
    let from = 0
    for (const match of bare) {
      const token = match[1]
      const alone = line === token
      if (!/\d/.test(token) && !alone) continue
      const start = match.index ?? 0
      const name = cleanName(line.slice(from, start))
      from = start + match[0].length
      const hex = normaliseHex(token)
      if (hex) colours.push({ name, hex })
    }
  }

  return { colours, invalid }
}

export function hexToRgb(hex: string): Rgb {
  const value = (normaliseHex(hex) ?? "#000000").slice(1)
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  }
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const l = (max + min) / 2
  const delta = max - min
  if (delta === 0) return { h: 0, s: 0, l: Math.round(l * 100) }

  const s = delta / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === red) h = ((green - blue) / delta) % 6
  else if (max === green) h = (blue - red) / delta + 2
  else h = (red - green) / delta + 4
  h = Math.round(h * 60)
  if (h < 0) h += 360

  return { h, s: Math.round(s * 100), l: Math.round(l * 100) }
}

/** The three ways a swatch can be copied. */
export type Format = "hex" | "rgb" | "hsl"

export function formatColour(hex: string, format: Format): string {
  if (format === "rgb") {
    const { r, g, b } = hexToRgb(hex)
    return `rgb(${r}, ${g}, ${b})`
  }
  if (format === "hsl") {
    const { h, s, l } = rgbToHsl(hexToRgb(hex))
    return `hsl(${h}, ${s}%, ${l}%)`
  }
  return normaliseHex(hex) ?? hex
}

function channel(value: number): number {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio between two colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** Black or white, whichever reads better on this colour. */
export function textOn(hex: string): "#000000" | "#FFFFFF" {
  return contrastRatio(hex, "#000000") >= contrastRatio(hex, "#FFFFFF") ? "#000000" : "#FFFFFF"
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sat = s / 100
  const light = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return `#${[f(0), f(8), f(4)]
    .map((value) => Math.round(value * 255).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`
}

/** WCAG AA for large text and interface marks. */
export const AA_LARGE = 3

/**
 * Text colour for writing on a swatch: the swatch's own hue, made light or
 * dark enough to read, rather than plain white or black. A lilac gets a dark
 * lilac; an indigo gets a pale indigo.
 *
 * It takes the most tinted shade that passes AA for body text (4.5:1). On
 * mid-tone colours, such as a strong red, only pure white or black passes
 * that, which loses the tint entirely; there it settles for the most tinted
 * shade that passes 3:1 instead.
 */
export function inkFor(hex: string): string {
  const base = rgbToHsl(hexToRgb(hex))
  const lighter = textOn(hex) === "#FFFFFF"
  const extreme = lighter ? "#FFFFFF" : "#000000"
  const shade = (target: number): string => {
    let best = extreme
    for (let step = 0; step <= 50; step++) {
      const l = lighter ? 100 - step : step
      const candidate = hslToHex({ h: base.h, s: Math.min(base.s, 85), l })
      if (contrastRatio(candidate, hex) < target) break
      best = candidate
    }
    return best
  }
  const body = shade(AA_BODY)
  return body === extreme ? shade(AA_LARGE) : body
}

/** Contrast against white and black, rounded to one decimal place as WCAG tools show it. */
export function contrastSummary(hex: string): {
  white: number
  black: number
  whitePasses: boolean
  blackPasses: boolean
} {
  const white = contrastRatio(hex, "#FFFFFF")
  const black = contrastRatio(hex, "#000000")
  return {
    white: Math.floor(white * 10) / 10,
    black: Math.floor(black * 10) / 10,
    whitePasses: white >= AA_BODY,
    blackPasses: black >= AA_BODY,
  }
}

/** CIE Lab (D65), for judging how alike two colours look. */
export function hexToLab(hex: string): Lab {
  const { r, g, b } = hexToRgb(hex)
  const [lr, lg, lb] = [channel(r), channel(g), channel(b)]
  const x = (lr * 0.4124 + lg * 0.3576 + lb * 0.1805) / 0.95047
  const y = lr * 0.2126 + lg * 0.7152 + lb * 0.0722
  const z = (lr * 0.0193 + lg * 0.1192 + lb * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const [fx, fy, fz] = [f(x), f(y), f(z)]
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) }
}

export type NamedColour = { name: string; hex: string }

/** A name list ready for nearest-colour lookups. */
export type NameIndex = { name: string; lab: Lab }[]

export function indexNames(list: NamedColour[]): NameIndex {
  return list.flatMap(({ name, hex }) => {
    const normal = normaliseHex(hex)
    return normal ? [{ name, lab: hexToLab(normal) }] : []
  })
}

/** The name of the listed colour that looks most like this one. */
export function nearestName(hex: string, index: NameIndex): string {
  const target = hexToLab(hex)
  let best = ""
  let bestDistance = Number.POSITIVE_INFINITY
  for (const entry of index) {
    const dl = entry.lab.l - target.l
    const da = entry.lab.a - target.a
    const db = entry.lab.b - target.b
    const distance = dl * dl + da * da + db * db
    if (distance < bestDistance) {
      bestDistance = distance
      best = entry.name
    }
  }
  return best
}

/** `Brand accent` → `brand-accent`, for CSS custom properties. */
export function slug(name: string): string {
  return (
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "colour"
  )
}

/** The whole palette as CSS custom properties, one per line. Clashing names get a number. */
export function cssVariables(colours: NamedColour[]): string {
  const used = new Map<string, number>()
  const lines = colours.map(({ name, hex }) => {
    const base = slug(name || hex.replace(/^#/, ""))
    const count = (used.get(base) ?? 0) + 1
    used.set(base, count)
    const key = count === 1 ? base : `${base}-${count}`
    return `  --${key}: ${normaliseHex(hex) ?? hex};`
  })
  return `:root {\n${lines.join("\n")}\n}`
}

/** Hex codes that appear more than once, so the block can flag them. */
export function duplicateHexes(colours: { hex: string }[]): Set<string> {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const { hex } of colours) {
    const normal = normaliseHex(hex)
    if (!normal) continue
    if (seen.has(normal)) repeated.add(normal)
    seen.add(normal)
  }
  return repeated
}
