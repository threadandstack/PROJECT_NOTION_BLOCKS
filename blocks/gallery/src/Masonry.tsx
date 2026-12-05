import { useEffect, useMemo, useState } from "react"
import { columnCount, masonry, type Photo } from "./gallery"
import { Caption, PhotoImage } from "./PhotoImage"

/** Space between photos, in pixels. */
const GAP = 8

type Props = {
  photos: Photo[]
  onOpen: (index: number) => void
  onBroken: (photo: Photo) => void
}

/**
 * The wall: photos at their own shapes, dealt into as many columns as the
 * block's width allows (one per ~240px), each to the shortest column so the
 * bottoms stay level. Clicking a photo opens it in the lightbox.
 */
export function Masonry({ photos, onOpen, onBroken }: Props) {
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  const [ratios, setRatios] = useState<Record<string, number>>({})

  // Measured on the next frame: changing layout inside the resize callback
  // trips the "ResizeObserver loop" error, which Notion treats as a crash.
  useEffect(() => {
    if (!node) return
    let frame: number | null = null
    const observer = new ResizeObserver(([entry]) => {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setWidth(entry.contentRect.width))
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [node])

  const columns = columnCount(width)
  const columnWidth = width > 0 ? (width - GAP * (columns - 1)) / columns : 240
  const layout = useMemo(
    () => masonry(photos.map((photo) => ratios[photo.id]), columns, GAP / columnWidth),
    [photos, ratios, columns, columnWidth]
  )

  const remember = (id: string, ratio: number) =>
    setRatios((current) => (Math.abs((current[id] ?? 0) - ratio) < 0.001 ? current : { ...current, [id]: ratio }))

  return (
    <div ref={setNode} className="masonry" style={{ ["--gap" as string]: `${GAP}px` }}>
      {layout.map((column, columnIndex) => (
        <div key={columnIndex} className="masonry-column">
          {column.map((index) => {
            const photo = photos[index]
            const ratio = ratios[photo.id]
            return (
              <button
                key={photo.id}
                type="button"
                className={`masonry-item ${ratio ? "is-loaded" : ""}`}
                style={{ aspectRatio: ratio ? `1 / ${ratio}` : "4 / 3" }}
                aria-label={`Open ${photo.name || "photo"} ${index + 1} of ${photos.length}`}
                onClick={() => onOpen(index)}
              >
                {/* Eager: a photo's shape decides its column, and lazy loading
                    would make photos jump between columns as the reader scrolls. */}
                <PhotoImage photo={photo} className="masonry-image" eager onRatio={remember} onBroken={onBroken} />
                <Caption photo={photo} />
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
