import type { Light } from "./shade.ts"
import { lightIn, paleFor, ROWS } from "./shade.ts"

/**
 * How Lightsmith darkens its photograph.
 *
 * The first shade (index.css) is on every photograph: about 43% through the
 * middle of the page, a little more at the top and the foot. The second shade
 * is shown only as far as the photograph is bright behind the words. The page
 * scrolls over the photograph, so words can sit anywhere across it, but a
 * photograph is rarely bright all the way down: the sky is, or the snow is.
 * So the window is judged in bands from top to foot, and each band gets what
 * the smallest words (--ink-faint, cream at 0.8) need to reach 4.5 to 1 on
 * the brightest thing in it. A dark band is left as it is.
 *
 * Keep these figures in step with `.content .backdrop-shade` in index.css.
 */

/** The smallest words on the page: --ink-faint. */
export const FAINT_INK = 0.8

/** The second shade at its strongest. Over the first shade's lightest 43% it comes to about 71%: 4.97 to 1 for the faintest words on pure white. */
export const SECOND_SHADE = 0.5

/** The first shade at its lightest within each band, top to foot. */
export const FIRST_SHADE = [0.45, 0.43, 0.44, 0.48]

/**
 * How much of the second shade to show at the top, at each line between two
 * bands, and at the foot: five values, each 0 to 1, for a fade that runs down
 * the page. A line between two bands takes the greater of their needs, so no
 * band is ever under-shaded by the fade into its neighbour.
 */
export function shadeOf(light: Light): number[] {
  const needs = FIRST_SHADE.map((base, row) =>
    paleFor(lightIn(light, { left: 0, right: 1, top: row / ROWS, bottom: (row + 1) / ROWS }), { base, full: SECOND_SHADE, ink: FAINT_INK })
  )
  return [needs[0], ...needs.slice(1).map((need, at) => Math.max(need, needs[at])), needs[needs.length - 1]]
}
