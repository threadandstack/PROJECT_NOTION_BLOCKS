import { useEffect, useState } from "react"
import { rollText } from "./roll"

/**
 * The page's few movements that CSS can't do alone. Everything here stands
 * still for a reader who has asked for less motion.
 */

export const prefersStill = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true

const easeOut = (part: number) => 1 - (1 - part) ** 3

/** A figure that counts up to its value once, when it first appears, in the time a view takes to arrive (--time-enter). */
export function Rolling({ text, ms = 300 }: { text: string; ms?: number }) {
  const [part, setPart] = useState(() => (prefersStill() ? 1 : 0))
  useEffect(() => {
    if (prefersStill()) return
    let frame = 0
    const started = performance.now()
    const step = (at: number) => {
      const next = Math.min(1, (at - started) / ms)
      setPart(next)
      if (next < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [ms])
  // The real figure is what a screen reader hears; the count is only for the eye.
  return (
    <span aria-label={text}>
      <span aria-hidden="true">{rollText(text, easeOut(part))}</span>
    </span>
  )
}
