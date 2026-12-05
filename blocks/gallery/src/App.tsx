import { getInstance } from "@notionhq/custom-blocks"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  GALLERIES_KEY,
  PHOTOS_KEY,
  readSettings,
  sameSettings,
  tagsOf,
  toPhotos,
  visiblePhotos,
  writeSettings,
  type Photo,
  type Settings,
} from "./gallery"
import { SettingsIcon } from "./icons"
import { Lightbox } from "./Lightbox"
import { Masonry } from "./Masonry"
import { createRow, useRows, type Row, type RowValue, type WriteResult } from "./rows"
import { SettingsMenu } from "./SettingsMenu"
import { Slideshow } from "./Slideshow"
import { usePopoverSpace } from "./usePopoverSpace"

/** How long to wait for Notion to answer a write: the bridge never answers one it rejects. */
const WRITE_TIMEOUT_MS = 10_000
const PHOTO_LIMIT = 200

/**
 * A photo gallery from a database with a Files & media property. Shown as a
 * masonry wall or a slideshow; clicking a photo opens it large, and left and
 * right flick through. Each photo's name, date and description sit quietly in
 * its bottom-right corner.
 *
 * The layout and which photos to show are saved in a row of the Galleries
 * database, found by this block's ID and created on the first change, so
 * viewing never writes.
 */
export function App() {
  const blockId = useMemo(() => {
    const instance = getInstance()
    return instance.type === "view" ? instance.viewId : instance.blockId
  }, [])
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuNode, setMenuNode] = useState<HTMLDivElement | null>(null)
  usePopoverSpace(root, menuOpen ? menuNode : null)
  const [open, setOpen] = useState<number | null>(null)
  const [pending, setPending] = useState<Settings | null>(null)
  const [writeError, setWriteError] = useState<string | null>(null)
  const [readOnly, setReadOnly] = useState(false)

  const photosQuery = useRows(PHOTOS_KEY, { limit: PHOTO_LIMIT })
  const galleryQuery = useRows(GALLERIES_KEY, { filter: { key: "block", richText: { equals: blockId } }, limit: 5 })
  const galleryRow = useMemo(() => pickRow(galleryQuery.rows), [galleryQuery.rows])
  const saved = useMemo(() => readSettings(galleryRow?.propertiesByKey.settings), [galleryRow])
  const settings = pending ?? saved

  useEffect(() => {
    setPending((current) => (current && sameSettings(current, saved) ? null : current))
  }, [saved])

  // Signed Notion file links expire. A photo that fails to load has its row
  // read again for fresh links, once; if it still fails, it's left out.
  const [fresh, setFresh] = useState<Record<string, Record<string, RowValue>>>({})
  const [broken, setBroken] = useState<Set<string>>(new Set())
  const retried = useRef(new Set<string>())
  const rowsById = useMemo(() => new Map(photosQuery.rows.map((row) => [row.id, row])), [photosQuery.rows])
  const onBroken = useCallback(
    (photo: Photo) => {
      if (!photo.hosted || retried.current.has(photo.rowId)) {
        setBroken((current) => (current.has(photo.url) ? current : new Set(current).add(photo.url)))
        return
      }
      retried.current.add(photo.rowId)
      void rowsById
        .get(photo.rowId)
        ?.reload()
        .then((values) => {
          if (values) setFresh((current) => ({ ...current, [photo.rowId]: values }))
          else setBroken((current) => new Set(current).add(photo.url))
        })
    },
    [rowsById]
  )

  const allPhotos = useMemo(
    () =>
      toPhotos(photosQuery.rows.map((row) => (fresh[row.id] ? { id: row.id, propertiesByKey: fresh[row.id] } : row))).filter(
        (photo) => !broken.has(photo.url)
      ),
    [photosQuery.rows, fresh, broken]
  )
  const tags = useMemo(() => tagsOf(allPhotos), [allPhotos])
  const photos = useMemo(() => visiblePhotos(allPhotos, settings.tags), [allPhotos, settings.tags])

  // Close the lightbox if its photos change under it.
  useEffect(() => {
    setOpen((at) => (at !== null && at >= photos.length ? null : at))
  }, [photos.length])

  // Settings writes run one at a time; the first creates the gallery's row.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const created = useRef<Row | null>(null)
  const latest = useRef({ galleryRow, settings })
  latest.current = { galleryRow, settings }

  const save = useCallback(
    (change: Partial<Settings>) => {
      const next = { ...latest.current.settings, ...change }
      setPending(next)
      setWriteError(null)
      queue.current = queue.current.then(async () => {
        const row = latest.current.galleryRow ?? created.current
        const properties = {
          settings: { type: "rich_text" as const, richText: [{ type: "text", text: { content: writeSettings(next) } }] },
        }
        const result = await withTimeout(async (): Promise<WriteResult> => {
          if (row) return row.update({ properties })
          const made = await createRow(GALLERIES_KEY, {
            ...properties,
            name: { type: "title", title: [{ type: "text", text: { content: "Gallery" } }] },
            block: { type: "rich_text", richText: [{ type: "text", text: { content: blockId } }] },
          })
          if (made.status === "success") created.current = made.row
          return made
        })
        if (result.status === "error") {
          setPending(null)
          if (isRefusal(result.error.message)) {
            setReadOnly(true)
            setMenuOpen(false)
            setWriteError("You can view this gallery but not change its settings.")
          } else {
            setWriteError(`Couldn't save that change: ${result.error.message}`)
          }
        }
      })
    },
    [blockId]
  )

  const loading = photosQuery.isLoading && photosQuery.rows.length === 0

  return (
    <div ref={setRoot} className="gallery-root">
      {!readOnly && !loading && allPhotos.length > 0 ? (
        <div className="gallery-toolbar">
          <button
            type="button"
            className={`icon-button ${menuOpen ? "is-active" : ""}`}
            aria-label="Gallery settings"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((on) => !on)}
          >
            <SettingsIcon />
          </button>
          {menuOpen ? (
            <SettingsMenu
              settings={settings}
              tags={tags}
              onChange={save}
              onClose={() => setMenuOpen(false)}
              menuRef={setMenuNode}
            />
          ) : null}
        </div>
      ) : null}

      {writeError ? (
        <div className="notice notice-error" role="alert">
          {writeError}
        </div>
      ) : null}

      {photosQuery.error ? (
        <div className="notice notice-error" role="alert">
          Couldn't load the photos: {photosQuery.error.message}
        </div>
      ) : loading ? (
        <div className="gallery-loading" aria-busy="true" aria-label="Loading photos">
          <span />
          <span />
          <span />
        </div>
      ) : allPhotos.length === 0 ? (
        <div className="empty">
          <p className="empty-title">No photos yet</p>
          <p className="empty-text">
            Add a row to the Photos database for each photo, with the image in its Photo property. Name, Date and
            Description show on the photo; Tags let a gallery show only some photos.
          </p>
        </div>
      ) : photos.length === 0 ? (
        <div className="empty">
          <p className="empty-title">No photos with these tags</p>
          <p className="empty-text">Choose other tags, or All photos, in the gallery's settings.</p>
        </div>
      ) : settings.layout === "slideshow" ? (
        <Slideshow photos={photos} onOpen={setOpen} onBroken={onBroken} />
      ) : (
        <Masonry photos={photos} onOpen={setOpen} onBroken={onBroken} />
      )}

      {open !== null && photos.length > 0 ? (
        <Lightbox photos={photos} index={open} root={root} onIndex={setOpen} onClose={() => setOpen(null)} onBroken={onBroken} />
      ) : null}
    </div>
  )
}

/** The gallery's settings row: the first by ID, so every viewer agrees if two were ever made. */
function pickRow(rows: Row[]): Row | undefined {
  return [...rows].sort((a, b) => a.id.localeCompare(b.id))[0]
}

function isRefusal(message: string): boolean {
  return /permission|forbidden|not allowed|unauthori[sz]ed|read.?only|access/i.test(message)
}

async function withTimeout(run: () => Promise<WriteResult>): Promise<WriteResult> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<WriteResult>((resolve) => {
    timer = setTimeout(
      () => resolve({ status: "error", error: { message: "Notion didn't respond. Try the change again." } }),
      WRITE_TIMEOUT_MS
    )
  })
  try {
    return await Promise.race([run(), timeout])
  } catch (cause) {
    return { status: "error", error: { message: cause instanceof Error ? cause.message : String(cause) } }
  } finally {
    clearTimeout(timer)
  }
}
