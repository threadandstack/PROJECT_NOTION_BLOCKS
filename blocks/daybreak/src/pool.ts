/**
 * Which photograph of the pool to show. Every Daybreak page keeps this file
 * word for word, so they all settle on the same photograph.
 *
 * The pool is the photo database's rows for this part of the day, in a fixed
 * order. Unless someone has chosen, the day picks. Pressing "another
 * photograph" on any page writes the time to the next row's Chosen column;
 * the row chosen most recently today is the one every page shows. `mine` is
 * this page's own press, used at once while Notion catches up.
 */
export type PoolEntry = { photo: { id: number }; chosen?: string }

export type OwnChoice = { id: number; at: number }

const sameDay = (one: Date, other: Date) =>
  one.getFullYear() === other.getFullYear() && one.getMonth() === other.getMonth() && one.getDate() === other.getDate()

/** The place in `entries` of the photograph to show. `entries` must not be empty. */
export function settle(entries: readonly PoolEntry[], now: Date, day: number, mine?: OwnChoice): number {
  let shared = -1
  let sharedAt = 0
  entries.forEach((entry, place) => {
    const at = entry.chosen ? Date.parse(entry.chosen) : NaN
    if (Number.isNaN(at) || !sameDay(new Date(at), now) || at <= sharedAt) return
    shared = place
    sharedAt = at
  })
  if (mine && mine.at > sharedAt) {
    const own = entries.findIndex((entry) => entry.photo.id === mine.id)
    if (own >= 0) return own
  }
  return shared >= 0 ? shared : ((day % entries.length) + entries.length) % entries.length
}

/**
 * The time to write to a row when it is chosen. Notion keeps a date to the
 * minute, so two presses in one minute would tie and pages could disagree
 * about which came last. Each choice is therefore stamped at least a minute
 * after the latest one already made today: the order of presses is the order
 * of the stamps, on every page.
 */
export function stamp(entries: readonly PoolEntry[], now: Date): number {
  let latest = 0
  for (const entry of entries) {
    const at = entry.chosen ? Date.parse(entry.chosen) : NaN
    if (!Number.isNaN(at) && sameDay(new Date(at), now) && at > latest) latest = at
  }
  const minute = Math.floor(now.getTime() / 60000) * 60000
  return Math.max(minute, latest + 60000)
}

/**
 * How light a photograph is, from the dominant colour Unsplash gives for it:
 * 0 is black, 1 is white. Nothing when the colour can't be read.
 */
export function lightness(colour: string | undefined): number | undefined {
  const match = /^#?([0-9a-f]{6})$/i.exec((colour ?? "").trim())
  if (!match) return undefined
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(match[1].slice(at, at + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * The darkest a photograph may be for each part of the day. A search for
 * "morning light forest" brings back deep woods as readily as open fields, and
 * a near-black photograph at eleven in the morning reads as the wrong time.
 * Night takes anything. A photograph whose colour is unknown is let through.
 */
export const DARKEST: Record<string, number> = { dawn: 0.12, morning: 0.28, afternoon: 0.28, evening: 0.12, night: 0 }

/** Whether a photograph suits a part of the day ("dawn", "Morning", and so on). */
export function suits(colour: string | undefined, band: string): boolean {
  const light = lightness(colour)
  return light === undefined || light >= (DARKEST[band.toLowerCase()] ?? 0)
}
