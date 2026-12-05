import { useEffect, useRef, useState } from "react"
import { wrapIndex, type Photo } from "./gallery"
import { ArrowIcon, CloseIcon } from "./icons"
import { Caption, PhotoImage } from "./PhotoImage"
import { usePopoverSpace } from "./usePopoverSpace"
import { useVisibleBand } from "./useVisibleBand"

/** The lightbox is never shorter than this, even over a short gallery: the block grows to fit it. */
const MIN_HEIGHT = 440

type Props = {
  photos: Photo[]
  index: number
  /** The gallery's root: the lightbox covers the part of it on screen. */
  root: HTMLElement | null
  onIndex: (index: number) => void
  onClose: () => void
  onBroken: (photo: Photo) => void
}

/**
 * One photo, large, over a dark backdrop. Left and right (keys or arrows)
 * flick to the neighbouring photo, wrapping at the ends; Esc, the close button
 * or a click on the backdrop closes it.
 *
 * A block can't draw over the Notion page, only inside its own frame, so the
 * lightbox covers the part of the gallery the reader can see.
 */
export function Lightbox({ photos, index, root, onIndex, onClose, onBroken }: Props) {
  const band = useVisibleBand(root, true)
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  usePopoverSpace(root, node)
  const returnFocus = useRef<Element | null>(null)
  const position = wrapIndex(index, photos.length)
  const photo = photos[position]

  // Take focus so the arrow keys work at once, and give it back on close.
  useEffect(() => {
    returnFocus.current = document.activeElement
    return () => {
      const target = returnFocus.current
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    node?.focus({ preventScroll: true })
  }, [node])

  // Fetch the neighbours ahead of time, so flicking is instant.
  useEffect(() => {
    for (const by of [-1, 1]) {
      const next = photos[wrapIndex(position + by, photos.length)]
      if (next) new Image().src = next.url
    }
  }, [photos, position])

  if (!photo) return null
  const step = (by: number) => onIndex(wrapIndex(position + by, photos.length))
  const top = band?.top ?? 0
  const height = Math.max(band?.height ?? MIN_HEIGHT, MIN_HEIGHT)

  return (
    <div
      ref={setNode}
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${photo.name || "Photo"}, ${position + 1} of ${photos.length}`}
      tabIndex={-1}
      style={{ top, height, ["--lightbox-height" as string]: `${height}px` }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose()
        else if (event.key === "ArrowLeft") step(-1)
        else if (event.key === "ArrowRight") step(1)
        else return
        event.preventDefault()
        event.stopPropagation()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <figure className="lightbox-figure" onClick={(event) => event.target === event.currentTarget && onClose()}>
        <PhotoImage key={photo.id} photo={photo} className="lightbox-image" eager onBroken={onBroken} />
        <Caption photo={photo} full />
      </figure>

      <span className="lightbox-counter">
        {position + 1} / {photos.length}
      </span>
      <button type="button" className="lightbox-close" aria-label="Close" onClick={onClose}>
        <CloseIcon />
      </button>
      {photos.length > 1 ? (
        <>
          <button type="button" className="lightbox-arrow is-prev" aria-label="Previous photo" onClick={() => step(-1)}>
            <ArrowIcon direction="left" />
          </button>
          <button type="button" className="lightbox-arrow is-next" aria-label="Next photo" onClick={() => step(1)}>
            <ArrowIcon direction="right" />
          </button>
        </>
      ) : null}
    </div>
  )
}
