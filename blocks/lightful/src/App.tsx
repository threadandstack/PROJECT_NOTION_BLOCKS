import type { CSSProperties } from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { postFor } from "./analytics"
import type { StatusKind } from "./Composer"
import { Composer } from "./Composer"
import { POST_LIMIT, RESULT_DAYS, RESULT_LIMIT, VIDEO_LIMIT } from "./config"
import { shadeOf } from "./backdrop"
import type { Seed } from "./Dashboard"
import { Dashboard } from "./Dashboard"
import type { Way } from "./Desk"
import { Calendar, Sent, Ways } from "./Desk"
import { Home } from "./Home"
import { PlusIcon, ShiftIcon } from "./icons"
import { prefersStill } from "./motion"
import type { Photo } from "./photos"
import { BAND_NAMES, bandAt, dayOfYear, minutesOf, paleOf, photoFor, poolPhoto, UNSPLASH_HOME } from "./photos"
import { LOADING_GRACE, quietFor } from "./states"
import { useSun } from "./sun"
import type { Reading } from "./shade"
import { lightOf, readPicture } from "./shade"
import { settle, stamp, suits } from "./pool"
import type { Post, Result } from "./posts"
import { compact, DRAFT_STATUSES, iconFor, NEW_STATUS, nextStep, planBoard, postName, settled, STATUS_IDEA, STATUS_PUBLISHED, summarise, toPosts, toResults, withStatuses } from "./posts"
import { Picker } from "./Picker"
import { Published } from "./Published"
import type { Row } from "./rows"
import { addRow, openLink, useRows, useSchemasByKey } from "./rows"
import { Board, ScratchPad } from "./Views"
import type { Video } from "./videoPlan"
import { nextVideoStep, toVideos, VIDEO_IDEA, VIDEO_STEPS } from "./videoPlan"
import { Videos } from "./Videos"
import type { StoryWrite } from "./story"
import { StoryBuilder } from "./StoryBuilder"
import { Wordmark } from "./Wordmark"

const NEWEST_FIRST = [{ key: "publishedAt", direction: "descending" as const }]

/** What fills the page. The first five are places to go; the last two are reached from them. */
type View = "home" | "board" | "scratch" | "story" | "videos" | "analytics" | "write" | "result"

/** Where the page opens, and where it returns when a post is closed. */
const HOME: View = "home"

const PLACES: { view: View; label: string }[] = [
  { view: "home", label: "Home" },
  { view: "scratch", label: "Scratchpad" },
  { view: "board", label: "Content board" },
  { view: "story", label: "Story builder" },
  { view: "videos", label: "Videos" },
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

/** True once a wait has lasted long enough to be worth mentioning (states.ts). */
function useLate(waiting: boolean): boolean {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!waiting) {
      setLate(false)
      return
    }
    const timer = setTimeout(() => setLate(true), LOADING_GRACE)
    return () => clearTimeout(timer)
  }, [waiting])
  return late
}

/** The window's width over its height, kept up as it is resized. */
function useWindowShape(): number {
  const measure = () => window.innerWidth / Math.max(1, window.innerHeight)
  const [shape, setShape] = useState(measure)
  useEffect(() => {
    const update = () => setShape(measure())
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])
  return shape
}

/** How long to wait for the photo database before showing one of the page's own photographs. */
const POOL_WAIT = 4000

/** The photograph, full bleed. It is fetched before it is shown, so one that won't load is never half drawn. */
function Backdrop({ photo, onSettled }: { photo: Photo; onSettled: (shown: boolean) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  // The photograph read small, to see how bright it is behind the words (shade.ts).
  const [reading, setReading] = useState<{ id: number; picture: Reading } | null>(null)
  const shape = useWindowShape()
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
  // Until the photograph has been read, or if it can't be, go by its dominant colour.
  const shade = useMemo(() => {
    if (!reading || reading.id !== photo.id) return Array.from({ length: 5 }, () => photo.pale ?? paleOf(photo.tone))
    return shadeOf(lightOf(reading.picture.pixels, reading.picture.width, reading.picture.height, shape))
  }, [reading, photo, shape])
  const pales = Object.fromEntries(shade.map((share, at) => [`--pale-${at}`, share]))
  return (
    <div className="backdrop" style={{ backgroundColor: photo.tone, ...pales } as CSSProperties} aria-hidden="true">
      {url && <div key={url} className="backdrop-photo" style={{ backgroundImage: `url(${url})` }} />}
      <div className="backdrop-shade" />
    </div>
  )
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
          const found = poolPhoto(row.id, row.propertiesByKey)
          const chosen = row.propertiesByKey.chosen
          // A photograph too dark for this part of the day is left out, on every Daybreak page alike.
          const colour = row.propertiesByKey.colour
          if (!suits(typeof colour === "string" ? colour : undefined, band)) return []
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

  const postRows = useRows("posts", { limit: POST_LIMIT })
  const resultRows = useRows("results", { sorts: NEWEST_FIRST, limit: RESULT_LIMIT })
  const schemas = useSchemasByKey("posts")

  const posts = useMemo(() => toPosts(postRows.rows), [postRows.rows])
  // A card moved on the board shows in its new column at once; `moved` holds the move until Notion answers.
  const [moved, setMoved] = useState<Record<string, string>>({})
  const board = useMemo(() => planBoard(withStatuses(posts, moved)), [posts, moved])
  useEffect(() => {
    const done = settled(posts, moved)
    if (done.length === 0) return
    setMoved((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !done.includes(id))))
  }, [posts, moved])
  const results = useMemo(() => toResults(resultRows.rows), [resultRows.rows])
  const summary = useMemo(() => summarise(results, now, RESULT_DAYS), [results, now])

  const channels = useMemo(() => {
    const schema = schemas.channels as { options?: readonly { name?: string }[] } | undefined
    return (schema?.options ?? []).flatMap((option) => (option.name ? [option.name] : []))
  }, [schemas.channels])
  const statusKind: StatusKind = (schemas.status as { type?: string } | undefined)?.type === "status" ? "status" : "select"
  const statusWrite = (name: string) => (statusKind === "status" ? { type: "status" as const, status: { name } } : { type: "select" as const, select: { name } })

  const [view, setView] = useState<View>(HOME)
  // The post on the writing surface: an id once it exists, "new" before it does.
  const [open, setOpen] = useState<string>("new")
  // Counts each change of post, so a new post keeps its surface when it gains an id.
  const [session, setSession] = useState(0)
  // A result chosen from the analytics that has no post written here.
  const [picked, setPicked] = useState<string | null>(null)
  // True while the reader is on a post they reached from the analytics, so they can go back.
  const [fromAnalytics, setFromAnalytics] = useState(false)
  // Which way the posts are being looked over: the board, the calendar or what has been sent.
  const [way, setWay] = useState<Way>("board")
  // True while the reader is on a post they reached from Sent, so they can go back to it.
  const [fromSent, setFromSent] = useState(false)
  // What the next new post starts from: a post used again, or a day chosen on the calendar.
  const [seed, setSeed] = useState<Seed | undefined>()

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
      setFromSent(false)
      setView(next)
    })
  const show = (id: string, viaAnalytics = false, from?: Seed) =>
    change(() => {
      setSession((count) => count + 1)
      setSeed(id === "new" ? from : undefined)
      setOpen(id)
      setFromAnalytics(viaAnalytics)
      setFromSent(view === "board" && way === "sent" && id !== "new")
      setView("write")
    })
  /** Start a new draft from a post that has gone out. Pictures are not carried over. */
  const again = (from: Seed) => show("new", false, from)
  /** A post chosen from the analytics: the post as written here if there is one, else what the analytics hold. */
  const pick = (result: Result) => {
    const written = postFor(result, posts)
    if (written && written.status === STATUS_PUBLISHED) return show(written.id, true)
    const sent = view === "board" && way === "sent"
    change(() => {
      setPicked(result.id)
      setFromAnalytics(!sent)
      setFromSent(sent)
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

  const postsLate = useLate(postRows.isLoading)
  const quiet = quietFor(
    { loading: postRows.isLoading, late: postsLate, failed: Boolean(postRows.error), have: posts.length > 0 },
    { fetching: "Fetching your posts…", failed: "Your posts can't be read. Reload this page, or approve its access again in Notion." }
  )
  const figuresLate = useLate(resultRows.isLoading)
  const figuresQuiet = quietFor(
    { loading: resultRows.isLoading, late: figuresLate, failed: Boolean(resultRows.error), have: results.length > 0 },
    { fetching: "Fetching the figures…", failed: "The figures can't be read. Reload this page, or approve its access again in Notion." }
  )
  const openUrl = async (url: string) => {
    const opened = await openLink(url)
    if (opened.status === "error") setNotice(`Couldn't open that. ${opened.error.message}`)
  }

  // Everything on the scratchpad, in the order Notion gives it, so a row stays put when its circle is pressed.
  // `stepped` is a press not yet answered by Notion: it shows at once.
  const [stepped, setStepped] = useState<Record<string, string>>({})
  const scratch = useMemo(
    () =>
      posts
        .filter((post) => DRAFT_STATUSES.includes(post.status))
        .map((post) => (stepped[post.id] && stepped[post.id] !== post.status ? { ...post, status: stepped[post.id], icon: iconFor(stepped[post.id]) } : post)),
    [posts, stepped]
  )
  const step = async (post: Post<Row>) => {
    const next = nextStep(post.status)
    setStepped((current) => ({ ...current, [post.id]: next.status }))
    // The row's own Notion icon moves with it, as an automation in the database would move it.
    const moved = await post.row.update({ properties: { status: statusWrite(next.status) }, icon: next.icon })
    if (moved.status === "error") {
      setStepped((current) => {
        const { [post.id]: _undone, ...rest } = current
        return rest
      })
      setNotice(`Couldn't change that. ${moved.error.message}`)
    }
  }

  /** Put posts in another column of the board. One that Notion refuses goes back, and the page says so. */
  const moveTo = (moving: readonly Post<Row>[], status: string) => {
    setMoved((current) => ({ ...current, ...Object.fromEntries(moving.map((post) => [post.id, status])) }))
    for (const post of moving) {
      void post.row
        .update({ properties: { status: statusWrite(status) }, icon: iconFor(status) })
        .catch((thrown: unknown) => ({ status: "error", error: { message: thrown instanceof Error ? thrown.message : String(thrown) } }) as const)
        .then((saved) => {
          if (saved.status !== "error") return
          setMoved((current) => {
            const { [post.id]: _undone, ...rest } = current
            return rest
          })
          setNotice(`“${postName(post)}” couldn't be moved, and is back where it was. ${saved.error.message}`)
        })
    }
  }

  // A post that is open for writing and has since been deleted: the writing surface lets go of it,
  // so nothing typed there can bring the post back as a new one.
  useEffect(() => {
    if (open === "new" || view === "write" || postRows.isLoading) return
    if (!posts.some((post) => post.id === open)) {
      setSession((count) => count + 1)
      setOpen("new")
    }
  }, [open, view, posts, postRows.isLoading])

  const addIdea = async (name: string): Promise<boolean> => {
    const made = await addRow("posts", { title: { type: "title", title: [{ plainText: name }] }, status: statusWrite(STATUS_IDEA) }, iconFor(STATUS_IDEA)).catch(
      (thrown: unknown) => ({ status: "error", error: { message: thrown instanceof Error ? thrown.message : String(thrown) } }) as const
    )
    if (made.status === "error") {
      setNotice(`Couldn't add the idea. ${made.error.message}`)
      return false
    }
    return true
  }
  const startDrafting = async (idea: Post<Row>) => {
    const moved = await idea.row.update({ properties: { status: statusWrite(NEW_STATUS) }, icon: iconFor(NEW_STATUS) })
    if (moved.status === "error") {
      setNotice(`Couldn't move it to drafting. ${moved.error.message}`)
      return
    }
    show(idea.id)
  }

  // Story Builder: a post's campaign and its number in it, saved on the post's own row.
  /** True once Notion has taken it, or Notion's reason. `silent` leaves saying so to Story builder. */
  const saveStory = async (post: Post<Row>, write: StoryWrite, silent = false): Promise<true | string> => {
    const saved = await post.row
      .update({
        properties: {
          campaign: { type: "select", select: write.campaign ? { name: write.campaign } : null },
          storyOrder: { type: "number", number: write.storyOrder ?? null },
        },
      })
      .catch((thrown: unknown) => ({ status: "error", error: { message: thrown instanceof Error ? thrown.message : String(thrown) } }) as const)
    if (saved.status === "error") {
      if (!silent) setNotice(`Couldn't move that post. ${saved.error.message}`)
      return saved.error.message
    }
    return true
  }

  // Videos: planned here, written in their own Notion pages. A page with no videos database connected simply has none.
  const videoRows = useRows("videos", { limit: VIDEO_LIMIT })
  const videoSchemas = useSchemasByKey("videos")
  const videos = useMemo(() => toVideos(videoRows.rows), [videoRows.rows])
  const videoStatus = videoSchemas.status as { type?: string; options?: readonly { name?: string }[] } | undefined
  const videoSteps = useMemo(() => {
    const names = (videoStatus?.options ?? []).flatMap((option) => (option.name ? [option.name] : []))
    return names.length ? names : VIDEO_STEPS.map((entry) => entry.status)
  }, [videoStatus])
  const videoWrite = (name: string) => (videoStatus?.type === "select" ? { type: "select" as const, select: { name } } : { type: "status" as const, status: { name } })
  const [videoStepped, setVideoStepped] = useState<Record<string, string>>({})
  const shownVideos = useMemo(
    () => videos.map((video) => (videoStepped[video.id] && videoStepped[video.id] !== video.status ? { ...video, status: videoStepped[video.id] } : video)),
    [videos, videoStepped]
  )
  const stepVideo = async (video: Video<Row>) => {
    const next = nextVideoStep(video.status, videoSteps)
    setVideoStepped((current) => ({ ...current, [video.id]: next.status }))
    const moved = await video.row.update({ properties: { status: videoWrite(next.status) } })
    if (moved.status === "error") {
      setVideoStepped((current) => {
        const { [video.id]: _undone, ...rest } = current
        return rest
      })
      setNotice(`Couldn't change that. ${moved.error.message}`)
    }
  }
  const addVideo = async (name: string): Promise<boolean> => {
    const made = await addRow("videos", { title: { type: "title", title: [{ plainText: name }] }, status: videoWrite(VIDEO_IDEA) }).catch(
      (thrown: unknown) => ({ status: "error", error: { message: thrown instanceof Error ? thrown.message : String(thrown) } }) as const
    )
    if (made.status === "error") {
      setNotice(`Couldn't add the video. ${made.error.message}`)
      return false
    }
    return true
  }
  const openVideo = async (video: Video<Row>) => {
    const opened = await video.row.open()
    if (opened.status === "error") setNotice(`Couldn't open that. ${opened.error.message}`)
  }
  const videosLate = useLate(videoRows.isLoading)
  const videosQuiet = quietFor(
    { loading: videoRows.isLoading, late: videosLate, failed: Boolean(videoRows.error), have: videos.length > 0 },
    { fetching: "Fetching your videos…", failed: "The videos can't be read. Connect the Videos database to this page in Notion." }
  )

  // Which place is lit: a post being written or read belongs to none of them, except one reached from the analytics.
  const cameFrom: View | null = fromSent ? "board" : fromAnalytics ? "analytics" : null
  const lit: View | null = view === "write" ? cameFrom : view === "result" ? (cameFrom ?? "analytics") : view
  const backLabel = cameFrom === "board" ? "Back to Sent" : "Back to analytics"
  const ways = <Ways way={way} onWay={setWay} />

  return (
    <div className="daybreak content">
      {waitingForPool ? <div className="backdrop" aria-hidden="true" /> : <Backdrop photo={photo} onSettled={photoSettled} />}

      <header className="top">
        <button type="button" className="mark" aria-label="Home" onClick={() => go(HOME)}>
          <Wordmark className="mark-logo mark-word" />
        </button>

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
              {place.view === "scratch" && scratch.length > 0 && <span className="menu-count">{scratch.length}</span>}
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
            onBack={cameFrom ? () => go(cameFrom) : undefined}
            backLabel={backLabel}
            onAgain={again}
          />
        ) : (
          <Composer
            key={session}
            post={openPost}
            seed={seed}
            channels={channels}
            statusKind={statusKind}
            now={now}
            onCreated={(id) => setOpen(id)}
            onClose={() =>
              change(() => {
                setSession((count) => count + 1)
                setOpen("new")
                setFromAnalytics(false)
                setFromSent(false)
                setView(HOME)
              })
            }
            onNotice={setNotice}
          />
        )}
      </main>

      {view !== "write" && (
        <div className={leaving ? "dash-surface is-leaving" : "dash-surface"}>
          {view === "home" && (
            <Home
              board={board}
              results={results}
              now={now}
              quiet={quiet}
              figuresQuiet={figuresQuiet}
              hasResults={results.length > 0}
              videos={shownVideos}
              videosQuiet={videosQuiet}
              onOpenVideo={(video) => void openVideo(video)}
              onOpen={(post) => show(post.id)}
              onPick={pick}
              onGo={go}
              onNew={() => show("new")}
              onAdd={addIdea}
            />
          )}
          {view === "story" && <StoryBuilder posts={posts} now={now} quiet={quiet} onOpen={(post) => show(post.id)} onSave={saveStory} onNotice={setNotice} />}
          {view === "videos" && <Videos videos={shownVideos} steps={videoSteps} quiet={videosQuiet} onAdd={addVideo} onStep={(video) => void stepVideo(video)} onOpen={(video) => void openVideo(video)} />}
          {view === "board" && way === "board" && <Board board={board} now={now} quiet={quiet} ways={ways} onOpen={(post) => show(post.id)} onNew={() => show("new")} onMove={moveTo} />}
          {view === "board" && way === "calendar" && (
            <Calendar
              board={board}
              now={now}
              quiet={quiet}
              ways={ways}
              onOpen={(post) => show(post.id)}
              onNew={(day) => show("new", false, { copy: "", channels: [], firstComment: "", publishAt: `${day}T09:00` })}
            />
          )}
          {view === "board" && way === "sent" && (
            <Sent published={board.published} results={results} now={now} quiet={quiet} ways={ways} onOpen={(post) => show(post.id)} onPick={pick} onLive={(url) => void openUrl(url)} onAgain={again} />
          )}
          {view === "scratch" && (
            <ScratchPad ideas={scratch} quiet={quiet} onAdd={addIdea} onOpen={(post) => show(post.id)} onDraft={(post) => void startDrafting(post)} onStep={(post) => void step(post)} />
          )}
          {view === "analytics" && (
            <Dashboard results={results} posts={posts} now={now} partial={resultRows.hasMore} quiet={figuresQuiet} onPick={pick} onAgain={again} />
          )}
          {view === "result" && pickedResult && (
            <Published key={pickedResult.id} result={pickedResult} results={results} now={now} onOpen={(url) => void openUrl(url)} onBack={() => go(cameFrom ?? "analytics")} backLabel={backLabel} onAgain={again} />
          )}
        </div>
      )}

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
