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
