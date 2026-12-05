import { formatDate, type Photo } from "./gallery"

type Props = {
  photo: Photo
  className?: string
  /** Lazy for the wall and thumbnails; eager for the photo being looked at. */
  eager?: boolean
  onRatio?: (id: string, ratio: number) => void
  onBroken?: (photo: Photo) => void
}

/**
 * One photo. Reports its shape once loaded, so the masonry can place it, and
 * reports a failed load, which usually means a signed Notion link has expired.
 */
export function PhotoImage({ photo, className, eager = false, onRatio, onBroken }: Props) {
  return (
    <img
      className={className}
      src={photo.url}
      alt={photo.description || photo.name || ""}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      onLoad={(event) => {
        const image = event.currentTarget
        if (image.naturalWidth > 0) onRatio?.(photo.id, image.naturalHeight / image.naturalWidth)
      }}
      onError={() => onBroken?.(photo)}
    />
  )
}

/** The information overlaid on a photo: name and date, with the description beneath. */
export function Caption({ photo, full = false }: { photo: Photo; full?: boolean }) {
  const date = formatDate(photo.date)
  if (!photo.name && !date && !(full && photo.description)) return null
  return (
    <span className="caption">
      {photo.name || date ? (
        <span className="caption-line">
          {photo.name ? <span className="caption-name">{photo.name}</span> : null}
          {date ? <span className="caption-date">{date}</span> : null}
        </span>
      ) : null}
      {full && photo.description ? <span className="caption-description">{photo.description}</span> : null}
    </span>
  )
}
