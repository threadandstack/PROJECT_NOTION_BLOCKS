import type { Light, Reading } from "./shade"
import { lightIn, lightOf, paleFor } from "./shade.ts"

/**
 * Where Daybreak's words sit, and how much of the second shade each place
 * gets. `base` is the least the first shade gives there on any photograph;
 * `full` is the second shade at its strongest there (the same figure as in
 * index.css: change them together). The words are judged at the strength of
 * the softer ink, which is what due dates, the weather and the menus use.
 *
 * Each place is only as wide as its words. A bright middle of the picture,
 * where nothing is written, must not darken the sides: when it did, a pale
 * sky lit the centre like a lamp with a dark ring round it.
 */
const PLACES = {
  /** The calendar and the tasks: the left third. */
  left: { regions: [{ left: 0, right: 0.33, top: 0.25, bottom: 0.86 }], base: 0.1, full: 0.64 },
  /** The date, the time and the greeting: the right third. */
  right: { regions: [{ left: 0.7, right: 1, top: 0.25, bottom: 0.75 }], base: 0.16, full: 0.6 },
  /** The logo and the menus at one end, the weather at the other. Nothing is written between them. */
  top: {
    regions: [
      { left: 0, right: 0.45, top: 0, bottom: 0.2 },
      { left: 0.84, right: 1, top: 0, bottom: 0.2 },
    ],
    base: 0.35,
    full: 0.5,
  },
  /** This week and the credit at the left, the word of the day in the middle. */
  foot: { regions: [{ left: 0, right: 0.6, top: 0.86, bottom: 1 }], base: 0.4, full: 0.45 },
  /** On a phone: one column of words down the whole page. */
  all: { regions: [{ left: 0, right: 1, top: 0, bottom: 1 }], base: 0.34, full: 0.5 },
} as const

/**
 * The middle, where nothing is written, takes most of what the sides were
 * given. A photograph that is pale all over is then dimmed nearly evenly,
 * a little lighter in the middle, and never shows a bright hole in a dark
 * ring. Seen on a foggy field in live Notion on 14 December 2026: at half,
 * the middle still glowed like a lamp.
 */
const MIDDLE = 0.85

const SOFT_INK = 0.84

export type Pales = Record<keyof typeof PLACES | "mid", number>

/** The same share everywhere: what the page shows until the photograph has been read. */
export const evenPales = (share: number): Pales => ({ left: share, right: share, top: share, foot: share, all: share, mid: share * MIDDLE })

/** The widest the words are laid out, in CSS pixels: the same figure as --stage in index.css. */
export const STAGE = 1320

/** The share of the window's width the words are laid out in: all of it, until the window is wider than the stage. */
export const stageShare = (windowWidth: number): number => Math.min(1, STAGE / Math.max(1, windowWidth))

/**
 * How much of the second shade to show in each place, 0 to 1, for a photograph
 * this bright there. On a very wide window the words keep to a stage in the
 * middle, so each place is looked for inside that share of the width.
 */
export function palesOf(light: Light, stage = 1): Pales {
  const across = (x: number) => (1 - stage) / 2 + x * stage
  const pales = evenPales(0)
  for (const place of Object.keys(PLACES) as (keyof typeof PLACES)[]) {
    const { regions, base, full } = PLACES[place]
    const lights = regions.map((region) => lightIn(light, { ...region, left: across(region.left), right: across(region.right) }))
    pales[place] = paleFor(Math.max(...lights), { base, full, ink: SOFT_INK })
  }
  pales.mid = ((pales.left + pales.right + pales.top + pales.foot) / 4) * MIDDLE
  return pales
}

/** The same, straight from a picture's pixels and the window's shape. */
export const palesFor = (reading: Reading, windowShape: number, stage = 1): Pales =>
  palesOf(lightOf(reading.pixels, reading.width, reading.height, windowShape), stage)

/** As CSS variables, rounded so a pixel's difference doesn't restyle the page. */
export const paleVars = (pales: Pales): Record<string, number> =>
  Object.fromEntries(Object.entries(pales).map(([place, share]) => [`--pale-${place}`, Math.round(share * 100) / 100]))
