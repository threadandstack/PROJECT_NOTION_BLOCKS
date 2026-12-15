/**
 * What a view says while it has nothing of its own to show.
 *
 * Nothing at all for the first second of fetching (most fetches are over by
 * then, and a word that flashes is worse than none), then one calm line. If
 * the read failed, what happened and what to do about it. Once there are
 * rows, or the read came back empty, null: the view speaks for itself.
 */

/** Holds a line's height while saying nothing, so nothing jumps when the words arrive. */
export const SILENT = "\u00a0"

/** How long a fetch runs before the page says it is fetching. */
export const LOADING_GRACE = 1000

export function quietFor(
  read: { loading: boolean; late: boolean; failed: boolean; have: boolean },
  words: { fetching: string; failed: string }
): string | null {
  if (read.have) return null
  if (read.failed) return words.failed
  if (read.loading) return read.late ? words.fetching : SILENT
  return null
}
