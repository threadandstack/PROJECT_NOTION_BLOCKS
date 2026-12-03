/**
 * Colour maths for the Bright up callout: from one hex, the card's pale tint at
 * rest, its text colour on that tint, and its text colour once filled. Pure, so
 * it is tested directly with `node --test`.
 */

export type Rgb = { r: number; g: number; b: number }
export type Hsl = { h: number; s: number; l: number }
export type Theme = "light" | "dark"

/** WCAG AA for body text. */
export const AA_BODY = 4.5

/** Notion's page backgrounds, which the resting tint is mixed towards. */
export const PAGE_BACKGROUND: Record<Theme, string> = { light: "#FFFFFF", dark: "#191919" }

/** How much of the colour goes into the resting tint. Dark pages need a little more to show. */
const TINT_STRENGTH: Record<Theme, number> = { light: 0.12, dark: 0.2 }

/** The text on a filled card when the colour is too light for white. */
export const NEAR_BLACK = "#191919"

/** Notion's own text colours (light theme), offered as presets so a card can match a page. */
export const NOTION_PRESETS: { name: string; hex: string }[] = [
  { name: "Default", hex: "#37352F" },
  { name: "Gray", hex: "#787774" },
  { name: "Brown", hex: "#9F6B53" },
  { name: "Orange", hex: "#D9730D" },
  { name: "Yellow", hex: "#CB912F" },
  { name: "Green", hex: "#448361" },
  { name: "Blue", hex: "#337EA9" },
  { name: "Purple", hex: "#9065B0" },
  { name: "Pink", hex: "#C14C8A" },
  { name: "Red", hex: "#D44C47" },
]

export const DEFAULT_COLOUR = "#337EA9"

const HEX_DIGITS = /^[0-9a-f]+$/i

/** `#RRGGBB` in upper case, from six or three digits with or without `#`; otherwise null. */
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

export function hexToRgb(hex: string): Rgb {
  const value = (normaliseHex(hex) ?? "#000000").slice(1)
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  }
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b]
    .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const l = (max + min) / 2
  const delta = max - min
  if (delta === 0) return { h: 0, s: 0, l: l * 100 }

  const s = delta / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === red) h = ((green - blue) / delta) % 6
  else if (max === green) h = (blue - red) / delta + 2
  else h = (red - green) / delta + 4
  h *= 60
  if (h < 0) h += 360
  return { h, s: s * 100, l: l * 100 }
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sat = s / 100
  const light = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return rgbToHex({ r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 })
}

/** Hue (0–360), saturation and value (0–100): the picker's square and slider. */
export type Hsv = { h: number; s: number; v: number }

export function hexToHsv(hex: string): Hsv {
  const { r, g, b } = hexToRgb(hex)
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const delta = max - Math.min(red, green, blue)
  let h = 0
  if (delta > 0) {
    if (max === red) h = ((green - blue) / delta) % 6
    else if (max === green) h = (blue - red) / delta + 2
    else h = (red - green) / delta + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : (delta / max) * 100, v: max * 100 }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const sat = Math.max(0, Math.min(100, s)) / 100
  const val = Math.max(0, Math.min(100, v)) / 100
  const f = (n: number) => {
    const k = (n + ((((h % 360) + 360) % 360) / 60)) % 6
    return val - val * sat * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return rgbToHex({ r: f(5) * 255, g: f(3) * 255, b: f(1) * 255 })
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

/** `amount` of `hex` mixed into `base`, channel by channel. */
export function mix(hex: string, base: string, amount: number): string {
  const top = hexToRgb(hex)
  const bottom = hexToRgb(base)
  return rgbToHex({
    r: bottom.r + (top.r - bottom.r) * amount,
    g: bottom.g + (top.g - bottom.g) * amount,
    b: bottom.b + (top.b - bottom.b) * amount,
  })
}

/**
 * The colour itself, darkened or lightened only as far as it takes to pass AA
 * on `background`. It moves away from the background: darker on a pale tint,
 * lighter on a dark one. If even black or white can't pass, it ends there.
 */
export function readableOn(hex: string, background: string): string {
  if (contrastRatio(hex, background) >= AA_BODY) return hex
  const base = rgbToHsl(hexToRgb(hex))
  const darker = luminance(background) > 0.18
  for (let step = 1; step <= 100; step++) {
    const l = darker ? base.l - step : base.l + step
    if (l < 0 || l > 100) break
    const candidate = hslToHex({ ...base, l })
    if (contrastRatio(candidate, background) >= AA_BODY) return candidate
  }
  return darker ? "#000000" : "#FFFFFF"
}

/** White on the filled card, or near-black when the colour is too light for white to read. */
export function filledText(hex: string): string {
  const onWhite = contrastRatio("#FFFFFF", hex)
  if (onWhite >= AA_BODY) return "#FFFFFF"
  return contrastRatio(NEAR_BLACK, hex) > onWhite ? NEAR_BLACK : "#FFFFFF"
}

export type CardColours = {
  /** The card's background at rest. */
  tint: string
  /** Text at rest: the colour, adjusted to pass AA on the tint. */
  ink: string
  /** The card's background on hover or focus: the colour itself. */
  fill: string
  /** Text on the filled card: a tint of the colour that passes AA on it. */
  fillInk: string
}

/**
 * The filled background. Usually the colour itself, but some mid-tones (Notion's
 * own blue and red among them) are too dark for near-black text and a shade
 * too light for white. Those are darkened, keeping their hue, just until white
 * text passes.
 */
export function fillFor(hex: string): string {
  if (contrastRatio(filledText(hex), hex) >= AA_BODY) return hex
  const base = rgbToHsl(hexToRgb(hex))
  for (let step = 1; step <= 100; step++) {
    const candidate = hslToHex({ ...base, l: Math.max(0, base.l - step) })
    if (contrastRatio("#FFFFFF", candidate) >= AA_BODY) return candidate
  }
  return "#000000"
}

/**
 * Text on the filled card, tinted with the card's own colour, as the palette
 * block labels its swatches: a pale red on a red card, a deep purple on a
 * lilac one. It goes lighter where white reads best and darker where
 * near-black does, keeping the hue, and stops at the most tinted shade that
 * still passes AA for body text.
 */
export function tintedInk(fill: string): string {
  const base = rgbToHsl(hexToRgb(fill))
  const lighter = filledText(fill) === "#FFFFFF"
  let best = filledText(fill)
  for (let step = 0; step <= 60; step++) {
    const candidate = hslToHex({ h: base.h, s: Math.min(base.s, 85), l: lighter ? 100 - step : step })
    if (contrastRatio(candidate, fill) < AA_BODY) break
    best = candidate
  }
  return best
}

/** Everything the card needs, worked out from one hex and the page's theme. */
export function cardColours(colour: string, theme: Theme): CardColours {
  const chosen = normaliseHex(colour) ?? DEFAULT_COLOUR
  const tint = mix(chosen, PAGE_BACKGROUND[theme], TINT_STRENGTH[theme])
  const fill = fillFor(chosen)
  return { tint, ink: readableOn(chosen, tint), fill, fillInk: tintedInk(fill) }
}
