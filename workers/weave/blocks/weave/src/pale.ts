import type { Light, Reading } from "./shade"
import { lightIn, lightOf, paleFor } from "./shade.ts"

/**
 * This page's words run down the middle of the window, top to foot, so the
 * photograph is judged across all of that. `base` is the least the first shade
 * gives on any photograph (the 61% in index.css); `full` is the second shade
 * at its strongest (also in index.css: change them together). The words are
 * judged at the strength of the faintest ink, which dates, counts and
 * placeholders use.
 */
const WORDS = { left: 0.04, right: 0.96, top: 0, bottom: 1 }
const BASE = 0.61
const FULL = 0.36
const FAINT_INK = 0.68

/** How much of the second shade to show, 0 to 1, for a photograph this bright behind the words. */
export const paleOfLight = (light: Light): number => Math.round(paleFor(lightIn(light, WORDS), { base: BASE, full: FULL, ink: FAINT_INK }) * 100) / 100

/** The same, straight from a picture's pixels and the window's shape. */
export const paleOfReading = (reading: Reading, windowShape: number): number => paleOfLight(lightOf(reading.pixels, reading.width, reading.height, windowShape))
