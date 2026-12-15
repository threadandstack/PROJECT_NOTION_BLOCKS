/**
 * Choosing several things at once: the sums behind Picker.tsx. No React and
 * no page in here, so it can be tested. The same file in every Daybreak page.
 */

export type Box = { left: number; top: number; right: number; bottom: number }

/** How far the pointer travels before a press becomes a drawn box, not a click. */
export const DRAG_START = 6

/** The box between two points, whichever way it was drawn. */
export const boxOf = (ax: number, ay: number, bx: number, by: number): Box => ({
  left: Math.min(ax, bx),
  top: Math.min(ay, by),
  right: Math.max(ax, bx),
  bottom: Math.max(ay, by),
})

export const overlaps = (one: Box, other: Box): boolean => one.left < other.right && one.right > other.left && one.top < other.bottom && one.bottom > other.top

/** The things a drawn box touches, in the order given. */
export const hits = (box: Box, things: readonly { id: string; box: Box }[]): string[] => things.filter((thing) => overlaps(box, thing.box)).map((thing) => thing.id)

/** Everything from one thing to another, in the order they are on the page. Either end missing gives just the far end. */
export function between(order: readonly string[], from: string, to: string): string[] {
  const start = order.indexOf(from)
  const end = order.indexOf(to)
  if (end < 0) return []
  if (start < 0) return [to]
  return order.slice(Math.min(start, end), Math.max(start, end) + 1)
}

/** Add a thing to what is chosen, or take it out if it is there. */
export const toggled = (chosen: readonly string[], id: string): string[] => (chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id])

/** Two lists as one, nothing twice. */
export const joined = (one: readonly string[], other: readonly string[]): string[] => [...one, ...other.filter((id) => !one.includes(id))]

/** "1 task", "3 tasks"; mixed kinds are "3 items". */
export function counted(nouns: readonly string[]): string {
  const count = nouns.length
  const same = nouns.every((noun) => noun === nouns[0])
  const noun = same && nouns[0] ? nouns[0] : "item"
  return `${count} ${count === 1 ? noun : `${noun}s`}`
}
