/** Counting a figure up, with no React in it. */

/**
 * A figure part-way to its value: "89,469" at a half is "44,735", "3.8%" is
 * "1.9%". The text keeps its shape (commas, decimals, what follows the
 * number); text with no number in it is returned as it is.
 */
export function rollText(text: string, part: number): string {
  const found = /-?\d[\d,]*(\.\d+)?/.exec(text)
  if (!found || part >= 1) return text
  const target = Number(found[0].replace(/,/g, ""))
  if (!Number.isFinite(target)) return text
  const decimals = found[1] ? found[1].length - 1 : 0
  const now = (target * Math.max(0, part)).toFixed(decimals)
  const [whole, rest] = now.split(".")
  const grouped = found[0].includes(",") ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : whole
  return text.slice(0, found.index) + grouped + (rest ? `.${rest}` : "") + text.slice(found.index + found[0].length)
}
