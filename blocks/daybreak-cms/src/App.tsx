import { useEffect, useMemo, useState } from "react"
import { postFor } from "./analytics"
import type { StatusKind } from "./Composer"
import { Composer } from "./Composer"
import { POST_LIMIT, RESULT_DAYS, RESULT_LIMIT } from "./config"
import { Dashboard } from "./Dashboard"
import { PlusIcon, ShiftIcon } from "./icons"
import { Logo } from "./Logo"
import { prefersStill } from "./motion"
import type { Photo } from "./photos"
import { bandAt, dayOfYear, photoFor } from "./photos"
import type { Post, Result } from "./posts"
import { compact, NEW_STATUS, planBoard, STATUS_IDEA, STATUS_PUBLISHED, summarise, toPosts, toResults } from "./posts"
import { Published } from "./Published"
import type { Row } from "./rows"
import { addRow, openLink, useRows, useSchemasByKey } from "./rows"
import { Board, PublishedList, ScratchPad } from "./Views"

const NEWEST_FIRST = [{ key: "publishedAt", direction: "descending" as const }]

/** What fills the page. The first three are places to go; the last two are reached from them. */
type View = "board" | "scratch" | "analytics" | "write" | "result"

const PLACES: { view: View; label: string }[] = [
  { view: "scratch", label: "Scratchpad" },
  { view: "board", label: "Content board" },
  { view: "analytics", label: "Analytics" },
]

/** The clock, to the minute. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/** Where the count of photographs stepped past is kept, for the day and part of day it was made in. */
const SHIFT_KEY = "daybreak-cms:shift"

function savedShift(scope: string): number {
  try {
    const saved = JSON.parse(localStorage.getItem(SHIFT_KEY) ?? "null") as { scope?: string; shift?: number } | null
    if (saved && saved.scope === scope && typeof saved.shift === "number") return saved.shift
  } catch {
    // Nothing kept, or nowhere to keep it: start from the day's own photograph.
  }
  return 0
}

function Backdrop({ photo, onShown }: { photo: Photo; onShown: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    photo
      .load()
      .then((module) => alive && setUrl(module.default))
      .catch(() => undefined)
      .finally(() => alive && onShown())
    return () => {
      alive = false
    }
  }, [photo])
  return (
    <div className="backdrop" style={{ backgroundColor: photo.tone }} aria-hidden="true">
      {url && <div key={url} className="backdrop-photo" style={{ backgroundImage: `url(${url})` }} />}
      <div className="backdrop-shade" />
    </div>
  )
}

export function App() {
  const now = useNow()
  // The photograph for this part of today, and how many the reader has stepped past it.
  const band = bandAt(now.getHours())
  const scope = `${dayOfYear(now)}:${band}`
  const [shift, setShift] = useState(() => ({ scope, by: savedShift(scope) }))
  const shiftBy = shift.scope === scope ? shift.by : 0
  const photo = useMemo(() => photoFor(band, dayOfYear(now) + shiftBy), [band, now.getDate(), shiftBy])
  // Until the new photograph is on screen the button turns, so a click is never met with nothing.
  const [shifting, setShifting] = useState(false)
  const nextPhoto = () => {
    const by = shiftBy + 1
    setShifting(true)
    setShift({ scope, by })
    try {
      localStorage.setItem(SHIFT_KEY, JSON.stringify({ scope, shift: by }))
    } catch {
      // The photograph still changes; it just won't be remembered.
    }
  }

  const postRows = useRows("posts", { limit: POST_LIMIT })
  const resultRows = useRows("results", { sorts: NEWEST_FIRST, limit: RESULT_LIMIT })
  const schemas = useSchemasByKey("posts")

  const posts = useMemo(() => toPosts(postRows.rows), [postRows.rows])
  const board = useMemo(() => planBoard(posts), [posts])
  const results = useMemo(() => toResults(resultRows.rows), [resultRows.rows])
  const summary = useMemo(() => summarise(results, now, RESULT_DAYS), [results, now])

  const channels = useMemo(() => {
    const schema = schemas.channels as { options?: readonly { name?: string }[] } | undefined
    return (schema?.options ?? []).flatMap((option) => (option.name ? [option.name] : []))
  }, [schemas.channels])
  const statusKind: StatusKind = (schemas.status as { type?: string } | undefined)?.type === "status" ? "status" : "select"
  const statusWrite = (name: string) => (statusKind === "status" ? { type: "status" as const, status: { name } } : { type: "select" as const, select: { name } })

  const [view, setView] = useState<View>("board")
  // The post on the writing surface: an id once it exists, "new" before it does.
  const [open, setOpen] = useState<string>("new")
  // Counts each change of post, so a new post keeps its surface when it gains an id.
  const [session, setSession] = useState(0)
  // A result chosen from the analytics that has no post written here.
  const [picked, setPicked] = useState<string | null>(null)
  // True while the reader is on a post they reached from the analytics, so they can go back.
  const [fromAnalytics, setFromAnalytics] = useState(false)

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

  const go = (next: View) =>
    change(() => {
      setFromAnalytics(false)
      setView(next)
    })
  const show = (id: string, viaAnalytics = false) =>
    change(() => {
      setSession((count) => count + 1)
      setOpen(id)
      setFromAnalytics(viaAnalytics)
      setView("write")
    })
  /** A post chosen from the analytics: the post as written here if there is one, else what the analytics hold. */
  const pick = (result: Result) => {
    const written = postFor(result, posts)
    if (written && written.status === STATUS_PUBLISHED) return show(written.id, true)
    change(() => {
      setPicked(result.id)
      setFromAnalytics(true)
      setView("result")
    })
  }
  const openPost = open !== "new" ? posts.find((post) => post.id === open) : undefined
  const pickedResult = picked ? results.find((result) => result.id === picked) : undefined

  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const quiet = postRows.error && posts.length === 0 ? "The posts aren't reachable just now." : postRows.isLoading && posts.length === 0 ? "Fetching…" : null
  const openUrl = async (url: string) => {
    const opened = await openLink(url)
    if (opened.status === "error") setNotice(`Couldn't open that. ${opened.error.message}`)
  }

  const addIdea = async (name: string): Promise<boolean> => {
    const made = await addRow("posts", { title: { type: "title", title: [{ plainText: name }] }, status: statusWrite(STATUS_IDEA) })
    if (made.status === "error") {
      setNotice(`Couldn't add the idea. ${made.error.message}`)
      return false
    }
    return true
  }
  const startDrafting = async (idea: Post<Row>) => {
    const moved = await idea.row.update({ properties: { status: statusWrite(NEW_STATUS) } })
    if (moved.status === "error") {
      setNotice(`Couldn't move it to drafting. ${moved.error.message}`)
      return
    }
    show(idea.id)
  }

  // Which place is lit: a post being written or read belongs to none of them, except one reached from the analytics.
  const lit: View | null = view === "write" ? (fromAnalytics ? "analytics" : null) : view === "result" ? "analytics" : view

  return (
    <div className="daybreak content">
      <Backdrop photo={photo} onShown={() => setShifting(false)} />

      <header className="top">
        <div className="mark">
          <Logo className="mark-logo" />
        </div>

        <nav className="menus" aria-label="Views">
          <button type="button" className="menu-button is-new" onClick={() => show("new")}>
            <PlusIcon /> New post
          </button>
          {PLACES.map((place) => (
            <button
              key={place.view}
              type="button"
              className={lit === place.view ? "menu-button is-open" : "menu-button"}
              aria-current={lit === place.view ? "page" : undefined}
              onClick={() => go(place.view)}
            >
              {place.label}
              {place.view === "scratch" && board.ideas.length > 0 && <span className="menu-count">{board.ideas.length}</span>}
            </button>
          ))}
        </nav>

        {/* Where Daybreak has the weather: how the last month went. Press it for the full analytics. */}
        {summary.posts > 0 && (
          <button type="button" className="figures" aria-label={`The last ${RESULT_DAYS} days. Opens the analytics.`} onClick={() => go("analytics")}>
            <span className="figures-row">
              <span className="figure">
                <span className="figure-value">{compact(summary.impressions)}</span>
                <span className="figure-label">seen</span>
              </span>
              <span className="figure">
                <span className="figure-value">{summary.engagement.toFixed(1)}%</span>
                <span className="figure-label">engaged</span>
              </span>
              <span className="figure">
                <span className="figure-value">{summary.posts}</span>
                <span className="figure-label">{summary.posts === 1 ? "post" : "posts"}</span>
              </span>
            </span>
            <span className="figures-period">Last {RESULT_DAYS} days</span>
          </button>
        )}
      </header>

      {/* The writing surface stays mounted while another view is up, so a draft in progress is kept. */}
      <main className={leaving ? "surface is-leaving" : "surface"} hidden={view !== "write"}>
        {openPost && openPost.status === STATUS_PUBLISHED ? (
          <Published
            key={openPost.id}
            post={openPost}
            results={results}
            now={now}
            onOpen={(url) => void openUrl(url)}
            onBack={fromAnalytics ? () => go("analytics") : undefined}
          />
        ) : (
          <Composer
            key={session}
            post={openPost}
            channels={channels}
            statusKind={statusKind}
            now={now}
            onCreated={(id) => setOpen(id)}
            onClose={() =>
              change(() => {
                setSession((count) => count + 1)
                setOpen("new")
                setFromAnalytics(false)
                setView("board")
              })
            }
            onNotice={setNotice}
          />
        )}
      </main>

      {view !== "write" && (
        <div className={leaving ? "dash-surface is-leaving" : "dash-surface"}>
          {view === "board" && <Board board={board} now={now} quiet={quiet} onOpen={(post) => show(post.id)} />}
          {view === "scratch" && (
            <ScratchPad ideas={board.ideas} quiet={quiet} onAdd={addIdea} onOpen={(post) => show(post.id)} onDraft={(post) => void startDrafting(post)} />
          )}
          {view === "analytics" && (
            <>
              <Dashboard results={results} now={now} partial={resultRows.hasMore} loading={resultRows.isLoading} onPick={pick} />
              {/* Every post written here that has gone out, under the figures. */}
              <PublishedList posts={board.published} results={results} now={now} quiet={quiet} onOpen={(post) => show(post.id, true)} />
            </>
          )}
          {view === "result" && pickedResult && (
            <Published key={pickedResult.id} result={pickedResult} results={results} now={now} onOpen={(url) => void openUrl(url)} onBack={() => go("analytics")} />
          )}
        </div>
      )}

      <footer className="foot">
        <button type="button" className={shifting ? "shift is-busy" : "shift"} onClick={nextPhoto} aria-label="Show another photograph" title="Another photograph">
          <ShiftIcon />
        </button>
        <span className="credit">Photograph by {photo.author}</span>
      </footer>

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
