import { useEffect, useRef, useState } from "react"
import { wrapIndex, type Photo } from "./gallery"
import { ArrowIcon, PauseIcon, PlayIcon } from "./icons"
import { Caption, PhotoImage } from "./PhotoImage"

/** How long each photo stays when playing. */
const SLIDE_MS = 5000

type Props = {
  photos: Photo[]
  onOpen: (index: number) => void
  onBroken: (photo: Photo) => void
}

/**
 * One photo at a time on a stage, with arrows either side, a row of
 * thumbnails beneath, and play to step through on its own. Clicking the photo
 * opens it in the lightbox; the arrow keys step while the slideshow has focus.
 */
export function Slideshow({ photos, onOpen, onBroken }: Props) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [hovering, setHovering] = useState(false)
  const strip = useRef<HTMLDivElement | null>(null)
  const current = photos[wrapIndex(index, photos.length)]
  const step = (by: number) => setIndex((at) => wrapIndex(at + by, photos.length))

  // Stay on a real photo when the list shrinks.
  useEffect(() => {
    setIndex((at) => (at >= photos.length ? 0 : at))
  }, [photos.length])

  // Playing pauses while the pointer is over the stage, so a reader can look.
  useEffect(() => {
    if (!playing || hovering || photos.length < 2) return
    const timer = window.setTimeout(() => step(1), SLIDE_MS)
    return () => window.clearTimeout(timer)
  }, [playing, hovering, index, photos.length])

  // Keep the current thumbnail in view. This scrolls the strip itself:
  // scrollIntoView would also scroll the Notion page around the block.
  useEffect(() => {
    const row = strip.current
    const thumb = row?.querySelector<HTMLElement>(".thumb.is-current")
    if (!row || !thumb) return
    // The strip is positioned, so offsetLeft is measured from its start.
    const left = thumb.offsetLeft
    if (left < row.scrollLeft) row.scrollLeft = left
    else if (left + thumb.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = left + thumb.offsetWidth - row.clientWidth
  }, [index])

  if (!current) return null
  const position = wrapIndex(index, photos.length)

  return (
    <div
      className="slideshow"
      tabIndex={0}
      aria-roledescription="slideshow"
      aria-label="Photos"
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") step(-1)
        else if (event.key === "ArrowRight") step(1)
        else return
        event.preventDefault()
      }}
    >
      <div className="stage" onPointerEnter={() => setHovering(true)} onPointerLeave={() => setHovering(false)}>
        {/* A blurred copy of the photo fills the stage behind it, so any shape sits well. */}
        <img className="stage-backdrop" src={current.url} alt="" aria-hidden="true" draggable={false} />
        <button
          type="button"
          className="stage-photo"
          aria-label={`Open ${current.name || "photo"} ${position + 1} of ${photos.length}`}
          onClick={() => onOpen(position)}
        >
          <PhotoImage key={current.id} photo={current} className="stage-image" eager onBroken={onBroken} />
        </button>
        <Caption photo={current} full />
        {photos.length > 1 ? (
          <>
            <button type="button" className="stage-arrow is-prev" aria-label="Previous photo" onClick={() => step(-1)}>
              <ArrowIcon direction="left" />
            </button>
            <button type="button" className="stage-arrow is-next" aria-label="Next photo" onClick={() => step(1)}>
              <ArrowIcon direction="right" />
            </button>
          </>
        ) : null}
      </div>

      {photos.length > 1 ? (
        <div className="slideshow-bar">
          <button
            type="button"
            className="play-button"
            aria-pressed={playing}
            aria-label={playing ? "Pause" : "Play"}
            onClick={() => setPlaying((on) => !on)}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <div ref={strip} className="thumbs" role="list">
            {photos.map((photo, at) => (
              <button
                key={photo.id}
                type="button"
                role="listitem"
                className={`thumb ${at === position ? "is-current" : ""}`}
                aria-label={`Show ${photo.name || "photo"} ${at + 1}`}
                aria-current={at === position}
                onClick={() => setIndex(at)}
              >
                <PhotoImage photo={photo} className="thumb-image" onBroken={onBroken} />
              </button>
            ))}
          </div>
          <span className="counter" aria-live="polite">
            {position + 1} / {photos.length}
          </span>
        </div>
      ) : null}
    </div>
  )
}
