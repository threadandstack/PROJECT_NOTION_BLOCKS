import { indexNames, nearestName, type NameIndex } from "./colour.ts"

/**
 * Names for colours pasted without one, from the open-source Color Name List
 * (github.com/meodai/color-names, MIT). The "best of" set has about 5,000
 * hand-picked names.
 *
 * The list is bundled with the block rather than fetched from the Color Name
 * API, so the block needs no network access and viewers aren't asked to
 * approve one. It is loaded only when someone adds colours, not on every view.
 */

let loading: Promise<NameIndex> | null = null

export function loadNames(): Promise<NameIndex> {
  loading ??= import("color-name-list/bestof").then((module) => indexNames(module.colornames))
  return loading
}

/** A name for this colour, or "" if the list couldn't be loaded. */
export async function suggestName(hex: string): Promise<string> {
  try {
    return nearestName(hex, await loadNames())
  } catch {
    return ""
  }
}
