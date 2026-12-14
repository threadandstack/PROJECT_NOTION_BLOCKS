import type { NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { PIECE_LIMIT } from "./config"
import { KindIcon, PlusIcon, ShiftIcon } from "./icons"
import { Library } from "./Library"
import { paleOfReading } from "./pale"
import type { Photo } from "./photos"
import { Picker } from "./Picker"
import { BAND_NAMES, bandAt, dayOfYear, minutesOf, paleOf, photoFor, poolPhoto, UNSPLASH_HOME } from "./photos"
import { type Reading, readPicture } from "./shade"
import type { Kind, Piece } from "./pieces"
import { KIND_ORDER, KINDS, NEW_EVENT_STATUS, NEW_STAGE, planLibrary, toPieces } from "./pieces"
import { settle, stamp, suits } from "./pool"
import type { Row, SourceProperty } from "./rows"
import { addRow, openLink, useRows, useSchemasByKey } from "./rows"
import { useSun } from "./sun"
import { Writer } from "./Writer"
import { Wordmark } from "./Wordmark"

/** The clock, to the minute. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  return now
}

const prefersStill = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true

/** How long to wait for the photo database before showing one of the page's own photographs. */
const POOL_WAIT = 4000

/** The photograph, full bleed. It is fetched before it is shown, so one that won't load is never half drawn. */
function Backdrop({ photo, onSettled }: { photo: Photo; onSettled: (shown: boolean) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  // The photograph read small, so the page can see how bright it is behind its words (shade.ts).
  const [reading, setReading] = useState<{ id: number; picture: Reading }>()
  const [windowShape, setWindowShape] = useState(() => window.innerWidth / Math.max(1, window.innerHeight))

  useEffect(() => {
    const measure = () => setWindowShape(window.innerWidth / Math.max(1, window.innerHeight))
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])
  const settled = useRef(onSettled)
  settled.current = onSettled
  useEffect(() => {
    let alive = true
    const fail = () => alive && settled.current(false)
    photo
      .load()
      .then((module) => {
        const image = new Image()
        image.onload = () => {
          if (!alive) return
          setUrl(module.default)
          settled.current(true)
          void readPicture(module.default).then((picture) => alive && picture && setReading({ id: photo.id, picture }))
        }
        image.onerror = fail
        image.src = module.default
      })
      .catch(fail)
    return () => {
      alive = false
    }
  }, [photo])
  // Until the photograph has been read, or if it can't be, its one dominant colour stands in for it.
  const pale = reading?.id === photo.id ? paleOfReading(reading.picture, windowShape) : (photo.pale ?? paleOf(photo.tone))
  return (
    <div className="backdrop" style={{ backgroundColor: photo.tone, "--pale": pale } as CSSProperties} aria-hidden="true">
      {url && <div key={url} className="backdrop-photo" style={{ backgroundImage: `url(${url})` }} />}
      <div className="backdrop-shade" />
    </div>
  )
}

/** Whether a database's column has an option of this name. */
function hasOption(schema: SourceProperty | undefined, name: string): boolean {
  return ((schema as { options?: readonly { name?: string }[] } | undefined)?.options ?? []).some((option) => option.name === name)
}

export function App() {
  const now = useNow()
  // The photograph: from the same pool as Daybreak, and the same one of it (see pool.ts).
  const sun = useSun()
  const band = bandAt(minutesOf(now), sun)
  const day = dayOfYear(now)
  const scope = `${day}:${band}`
  const poolFilter = useMemo(() => ({ key: "band", select: { equals: BAND_NAMES[band] } }), [band])
  const poolQuery = useRows("photos", { filter: poolFilter, limit: 300 })
  const pool = useMemo(
    () =>
      poolQuery.rows
        .flatMap((row) => {
          // A photograph too dark for this part of the day is left out, on every Daybreak page alike.
          const colour = row.propertiesByKey.colour
          if (!suits(typeof colour === "string" ? colour : undefined, band)) return []
          const found = poolPhoto(row.id, row.propertiesByKey)
          const chosen = row.propertiesByKey.chosen
          return found ? [{ photo: found, row, chosen: typeof chosen === "string" ? chosen : undefined }] : []
        })
        .sort((one, other) => one.photo.id - other.photo.id),
    [poolQuery.rows, band]
  )
  // If the database is slow or an image won't load, the page's own photographs step in.
  const [poolLate, setPoolLate] = useState(false)
  useEffect(() => {
    const wait = setTimeout(() => setPoolLate(true), POOL_WAIT)
    return () => clearTimeout(wait)
  }, [])
  const [poolBroken, setPoolBroken] = useState(false)
  const usePool = pool.length > 0 && !poolBroken
  const waitingForPool = !usePool && !poolBroken && !poolLate && poolQuery.isLoading
  const [mine, setMine] = useState<{ scope: string; id: number; at: number } | undefined>()
  const [own, setOwn] = useState(0)
  const place = usePool ? settle(pool, now, day, mine?.scope === scope ? mine : undefined) : 0
  const photo = usePool ? pool[place].photo : photoFor(band, day + own)
  // Until the new photograph is on screen the button turns, so a click is never met with nothing.
  const [shifting, setShifting] = useState(false)
  const photoSettled = useCallback((shown: boolean) => {
    setShifting(false)
    if (!shown) setPoolBroken(true)
  }, [])

  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const nextPhoto = () => {
    if (!usePool) {
      setShifting(true)
      setOwn((count) => count + 1)
      return
    }
    if (pool.length < 2) return
    // Shown here at once, and written to the row so every other Daybreak page follows.
    const next = pool[(place + 1) % pool.length]
    setShifting(true)
    const at = Math.max(stamp(pool, new Date()), mine?.scope === scope ? mine.at + 60000 : 0)
    setMine({ scope, id: next.photo.id, at })
    void next.row.update({ properties: { chosen: { type: "date", date: { start: new Date(at).toISOString() } } } }).then((saved) => {
      // Unsaved, the choice stays on this page only: say so, since the other pages won't follow.
      if (saved.status === "error") setNotice(`This photograph is only showing here: the choice couldn't be saved for your other Daybreak pages. ${saved.error.message}`)
    })
  }

  // The pieces: three databases, read side by side.
  const blogRows = useRows(KINDS.blog.source, { limit: PIECE_LIMIT })
  const buildRows = useRows(KINDS.build.source, { limit: PIECE_LIMIT })
  const eventRows = useRows(KINDS.event.source, { limit: PIECE_LIMIT })
  const schemas: Record<Kind, Record<string, SourceProperty | undefined>> = {
    blog: useSchemasByKey(KINDS.blog.source),
    build: useSchemasByKey(KINDS.build.source),
    event: useSchemasByKey(KINDS.event.source),
  }
  const pieces = useMemo<Piece<Row>[]>(
    () => [...toPieces("blog", blogRows.rows), ...toPieces("build", buildRows.rows), ...toPieces("event", eventRows.rows)],
    [blogRows.rows, buildRows.rows, eventRows.rows]
  )
  const queries = [blogRows, buildRows, eventRows]
  const unreachable = queries.some((query) => query.error) && pieces.length === 0
  const loading = queries.some((query) => query.isLoading) && pieces.length === 0
  const quiet = unreachable ? "The pieces can't be reached. Reload the page; if Notion asks, approve access again." : loading ? "Fetching…" : null

  // Which kind the library shows, and the piece on the writing surface.
  const [only, setOnly] = useState<Kind | undefined>()
  const [open, setOpen] = useState<{ kind: Kind; id: string; fresh: boolean } | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [making, setMaking] = useState(false)
  const shelves = useMemo(() => planLibrary(pieces, only), [pieces, only])
  const openPiece = open ? pieces.find((piece) => piece.kind === open.kind && piece.id.replace(/-/g, "") === open.id.replace(/-/g, "")) : undefined

  // Changing what fills the page: what is there fades out first, then what comes next fades in.
  const [leaving, setLeaving] = useState(false)
  const change = (to: () => void) => {
    if (prefersStill()) return to()
    setLeaving(true)
    setTimeout(() => {
      to()
      setLeaving(false)
    }, 170)
  }

  /** Make a new piece of a kind and open it to write, title first. */
  const make = async (kind: Kind) => {
    if (making) return
    setMaking(true)
    const info = KINDS[kind]
    const schema = schemas[kind]
    // Start it as a draft where the database has that option; otherwise leave Notion's own default.
    const properties: NotionPagePropertyWrites = { title: { type: "title", title: [] } }
    if (kind === "event") {
      if (hasOption(schema.status, NEW_EVENT_STATUS)) properties.status = { type: "status", status: { name: NEW_EVENT_STATUS } }
    } else if (hasOption(schema.stage, NEW_STAGE)) properties.stage = { type: "select", select: { name: NEW_STAGE } }
    const made = await addRow(info.source, properties).catch(
      (thrown: unknown) => ({ status: "error", error: { message: thrown instanceof Error ? thrown.message : String(thrown) } }) as const
    )
    setMaking(false)
    setChoosing(false)
    if (made.status === "error") return setNotice(`Couldn't make the ${info.label.toLowerCase()}. ${made.error.message}`)
    change(() => setOpen({ kind, id: made.id, fresh: true }))
  }

  return (
    <div className="daybreak weave">
      {waitingForPool ? <div className="backdrop" aria-hidden="true" /> : <Backdrop photo={photo} onSettled={photoSettled} />}

      <header className="top">
        <div className="mark">
          <Wordmark className="mark-logo mark-word" />
        </div>

        <nav className="menus" aria-label="Library">
          {choosing ? (
            <span className="choices is-new" role="group" aria-label="What kind of piece?">
              {KIND_ORDER.map((kind) => (
                <button key={kind} type="button" className="menu-button is-new" disabled={making} onClick={() => void make(kind)}>
                  <KindIcon kind={kind} size={14} /> {KINDS[kind].label}
                </button>
              ))}
              <button type="button" className="menu-button" onClick={() => setChoosing(false)}>
                Not now
              </button>
            </span>
          ) : (
            <button type="button" className="menu-button is-new" onClick={() => setChoosing(true)} aria-expanded="false">
              <PlusIcon /> New piece
            </button>
          )}
          {!choosing &&
            [undefined, ...KIND_ORDER].map((kind) => {
              const lit = !open && only === kind
              return (
                <button
                  key={kind ?? "all"}
                  type="button"
                  className={lit ? "menu-button is-open" : "menu-button"}
                  aria-current={lit ? "page" : undefined}
                  onClick={() =>
                    change(() => {
                      setOnly(kind)
                      setOpen(null)
                    })
                  }
                >
                  {kind ? KINDS[kind].plural : "Everything"}
                </button>
              )
            })}
        </nav>
      </header>

      <main className={leaving ? "surface is-leaving" : "surface"}>
        {open ? (
          <Writer
            key={`${open.kind}:${open.id}`}
            piece={openPiece}
            schemas={schemas[open.kind]}
            fresh={open.fresh}
            onClose={() => change(() => setOpen(null))}
            onNotice={setNotice}
          />
        ) : (
          <Library shelves={shelves} only={only} now={now} quiet={quiet} onOpen={(piece) => change(() => setOpen({ kind: piece.kind, id: piece.id, fresh: false }))} />
        )}
      </main>

      <footer className="foot">
        <button type="button" className={shifting ? "shift is-busy" : "shift"} onClick={nextPhoto} aria-label="Show another photograph" title="Another photograph">
          <ShiftIcon />
        </button>
        <p className="credit">
          {photo.place}
          {photo.profile ? (
            <span>
              Photo by{" "}
              <button type="button" className="credit-link" onClick={() => void openLink(photo.profile ?? "")}>
                {photo.author}
              </button>{" "}
              on{" "}
              <button type="button" className="credit-link" onClick={() => void openLink(UNSPLASH_HOME)}>
                Unsplash
              </button>
            </span>
          ) : (
            <span>Photograph by {photo.author}</span>
          )}
        </p>
      </footer>

      <Picker onNotice={setNotice} />

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
