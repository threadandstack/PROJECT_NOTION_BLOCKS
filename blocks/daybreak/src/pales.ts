import type { Light, Reading } from "./shade"
import { lightIn, lightOf, paleFor } from "./shade.ts"

/**
 * Where Daybreak's words sit, and how much of the second shade each place
 * gets. `base` is the least the first shade gives there on any photograph;
 * `full` is the second shade at its strongest there (the same figure as in
 * index.css: change them together). The words are judged at the strength of
 * the softer ink, which is what due dates, the weather and the menus use.
 */
const PLACES = {
  /** The calendar and the tasks. */
  left: { region: { left: 0, right: 0.5, top: 0.25, bottom: 0.86 }, base: 0.1, full: 0.64 },
  /** The date, the time and the greeting. */
  right: { region: { left: 0.6, right: 1, top: 0.25, bottom: 0.75 }, base: 0.16, full: 0.6 },
  /** The logo, the menus and the weather. */
  top: { region: { left: 0, right: 1, top: 0, bottom: 0.2 }, base: 0.35, full: 0.5 },
  /** This week, the credit and the word of the day. */
  foot: { region: { left: 0, right: 1, top: 0.86, bottom: 1 }, base: 0.4, full: 0.45 },
  /** On a phone: one column of words down the whole page. */
  all: { region: { left: 0, right: 1, top: 0, bottom: 1 }, base: 0.34, full: 0.5 },
} as const

const SOFT_INK = 0.84

export type Pales = Record<keyof typeof PLACES, number>

/** The same share everywhere: what the page shows until the photograph has been read. */
export const evenPales = (share: number): Pales => ({ left: share, right: share, top: share, foot: share, all: share })

/** How much of the second shade to show in each place, 0 to 1, for a photograph this bright there. */
export function palesOf(light: Light): Pales {
  const pales = evenPales(0)
  for (const place of Object.keys(PLACES) as (keyof typeof PLACES)[]) {
    const { region, base, full } = PLACES[place]
    pales[place] = paleFor(lightIn(light, region), { base, full, ink: SOFT_INK })
  }
  return pales
}

/** The same, straight from a picture's pixels and the window's shape. */
export const palesFor = (reading: Reading, windowShape: number): Pales => palesOf(lightOf(reading.pixels, reading.width, reading.height, windowShape))

/** As CSS variables, rounded so a pixel's difference doesn't restyle the page. */
export const paleVars = (pales: Pales): Record<string, number> =>
  Object.fromEntries(Object.entries(pales).map(([place, share]) => [`--pale-${place}`, Math.round(share * 100) / 100]))
