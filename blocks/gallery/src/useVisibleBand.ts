import { useEffect, useState } from "react"

/** The part of an element that is on screen, as a top offset and height within the element. */
export type Band = { top: number; height: number }

const THRESHOLDS = Array.from({ length: 101 }, (_, step) => step / 100)

/**
 * Where on screen the element is, while `active`.
 *
 * A block is an iframe sized to its content, so a tall gallery can run far
 * past the reader's screen, and the middle of the frame may be nowhere near
 * the photo they clicked. An IntersectionObserver reports the part of the
 * element that is visible in Notion's own window (it measures against the
 * top-level viewport even from inside the frame), so the lightbox can sit
 * exactly over what the reader can see.
 */
export function useVisibleBand(element: HTMLElement | null, active: boolean): Band | null {
  const [band, setBand] = useState<Band | null>(null)
  useEffect(() => {
    if (!element || !active) {
      setBand(null)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        const box = entry.boundingClientRect
        const seen = entry.intersectionRect
        const next = entry.isIntersecting && seen.height > 0
          ? { top: Math.max(0, seen.top - box.top), height: seen.height }
          : { top: 0, height: box.height }
        setBand((current) =>
          current && Math.abs(current.top - next.top) < 1 && Math.abs(current.height - next.height) < 1 ? current : next
        )
      },
      { threshold: THRESHOLDS }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, active])
  return band
}
