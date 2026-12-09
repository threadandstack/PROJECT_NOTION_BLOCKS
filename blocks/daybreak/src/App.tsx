import { getViewer } from "@notionhq/custom-blocks/users"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { Band, Task } from "./day"
import {
  bandAt,
  clock,
  dateNote,
  dayOfYear,
  daySummary,
  firstName,
  greeting,
  isoDay,
  longDate,
  minutesOf,
  outlook,
  planDay,
  PROGRESS_DONE,
  SCHEDULE_DONE,
  skyWord,
  toTasks,
} from "./day"
import { ChevronIcon, ShiftIcon, SkyIcon, TickIcon } from "./icons"
import { Logo } from "./Logo"
import { Menus } from "./TopMenus"
import type { Photo } from "./photos"
import { photoFor, poolPhoto, UNSPLASH_HOME } from "./photos"
import type { Row } from "./rows"
import { openLink, useRows, useSchemasByKey } from "./rows"
import { PLACE, useWeather } from "./weather"
import { wordFor } from "./words"

const TASKS = "tasks"
/** How many of today's tasks sit under the greeting before the rest move to the list. */
const CENTRE_LIMIT = 3
const PANEL_KEY = "daybreak-panel-open"
const SHIFT_KEY = "daybreak-photo-shift"
const PHOTOS = "photos"
/** How long the page waits for the photo database before showing a bundled photograph. */
const POOL_WAIT = 4000
const BAND_NAMES: Record<Band, string> = { dawn: "Dawn", morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "Night" }

type PageTask = Task<Row>

/** The current time, re-read when the minute changes (and when the tab wakes up). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () =>
      setNow((last) => {
        const next = new Date()
        return next.getMinutes() === last.getMinutes() && next.getHours() === last.getHours() ? last : next
      })
    const timer = setInterval(tick, 1000)
    document.addEventListener("visibilitychange", tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener("visibilitychange", tick)
    }
  }, [])
  return now
}

/** The signed-in person's first name, or nothing if Notion won't say. */
function useFirstName(): string {
  const [name, setName] = useState("")
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const viewer = await getViewer()
        if (viewer.status !== "success" || viewer.type !== "user") return
        const profile = await viewer.user.get()
        if (alive && profile.status === "success") setName(firstName(profile.data.name))
      } catch {
        // The greeting works without a name.
      }
    })()
    return () => {
      alive = false
    }
  }, [])
  return name
}

/**
 * How many photographs on from today's the reader has stepped. It is kept for
 * the day and that part of the day only, so the next one starts fresh.
 */
function readShift(scope: string): number {
  try {
    const saved = JSON.parse(localStorage.getItem(SHIFT_KEY) ?? "null") as { scope?: string; shift?: number } | null
    if (saved && saved.scope === scope && typeof saved.shift === "number") return saved.shift
  } catch {
    // Fall through to a fresh start.
  }
  // A random place to start, so the photograph for this part of the day can't be guessed.
  const start = Math.floor(Math.random() * 100000)
  try {
    localStorage.setItem(SHIFT_KEY, JSON.stringify({ scope, shift: start }))
  } catch {
    // It still works; a reload will just pick again.
  }
  return start
}

function readPanelOpen(): boolean {
  try {
    return localStorage.getItem(PANEL_KEY) === "1"
  } catch {
    return false
  }
}

/**
 * The photograph, full bleed. A new one fades in over the old one, so the
 * change from afternoon to evening is something you notice only afterwards.
 */
function Backdrop({ photo, onSettled }: { photo: Photo; onSettled: (shown: boolean) => void }) {
  const [layers, setLayers] = useState<{ id: number; url: string }[]>([])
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
          setLayers((current) => [...current.filter((layer) => layer.id !== photo.id).slice(-1), { id: photo.id, url: module.default }])
          settled.current(true)
        }
        image.onerror = fail
        image.src = module.default
      })
      .catch(fail)
    return () => {
      alive = false
    }
  }, [photo])

  return (
    <div className="backdrop" style={{ backgroundColor: photo.tone }} aria-hidden="true">
      {layers.map((layer) => (
        <div key={layer.id} className="backdrop-photo" style={{ backgroundImage: `url(${layer.url})` }} />
      ))}
      <div className="backdrop-shade" />
    </div>
  )
}

function TaskLine({
  task,
  today,
  closing,
  canTick,
  onTick,
}: {
  task: PageTask
  today: string
  closing: boolean
  canTick: boolean
  onTick: (task: PageTask) => void
}) {
  const note = dateNote(task, today)
  return (
    <li className={closing ? "task is-closing" : "task"}>
      <button
        type="button"
        className="task-tick"
        aria-label={`Mark “${task.title}” as done`}
        disabled={!canTick || closing}
        onClick={() => onTick(task)}
      >
        <TickIcon />
      </button>
      <button type="button" className="task-title" onClick={() => void task.row.open()} title="Open in Notion">
        {task.title}
      </button>
      {note && <span className={note.urgent ? "task-note is-urgent" : "task-note"}>{note.text}</span>}
    </li>
  )
}

export function App() {
  const now = useNow()
  const name = useFirstName()
  const weather = useWeather()

  const minutes = minutesOf(now)
  const today = isoDay(now)
  const band: Band = bandAt(minutes, weather?.sun)
  // The photograph belongs to the part of the day. The reader can step on to another of the same kind.
  const scope = `${today}-${band}`
  const [shift, setShift] = useState(() => ({ scope, by: readShift(scope) }))
  useEffect(() => {
    setShift((current) => (current.scope === scope ? current : { scope, by: readShift(scope) }))
  }, [scope])
  const shiftBy = shift.scope === scope ? shift.by : 0

  // The pool: every photograph in the database for this part of the day that isn't hidden.
  const poolFilter = useMemo(() => ({ key: "band", select: { equals: BAND_NAMES[band] } }), [band])
  const poolQuery = useRows(PHOTOS, { filter: poolFilter, limit: 300 })
  const pool = useMemo(
    () => poolQuery.rows.flatMap((row) => poolPhoto(row.id, row.propertiesByKey) ?? []).sort((one, other) => one.id - other.id),
    [poolQuery.rows]
  )
  // If the database is slow or an image won't load, the bundled photographs step in.
  const [poolLate, setPoolLate] = useState(false)
  useEffect(() => {
    const wait = setTimeout(() => setPoolLate(true), POOL_WAIT)
    return () => clearTimeout(wait)
  }, [])
  const [poolBroken, setPoolBroken] = useState(false)
  const usePool = pool.length > 0 && !poolBroken
  const waitingForPool = !usePool && !poolBroken && !poolLate && poolQuery.isLoading
  const pick = useCallback(
    (step: number) => (usePool ? pool[(shiftBy + step) % pool.length] : photoFor(band, dayOfYear(now) + shiftBy + step)),
    [usePool, pool, shiftBy, band, now]
  )
  const photo = pick(0)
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
  const word = wordFor(dayOfYear(now))

  // Only open work is asked for, so a long history of finished tasks never crowds out the list.
  const filter = useMemo(() => ({ key: "schedule", status: { doesNotEqual: SCHEDULE_DONE } }), [])
  const { rows, isLoading, error } = useRows(TASKS, { filter, limit: 300 })
  const schemas = useSchemasByKey(TASKS)

  const doneOptionId = useMemo(() => {
    const schema = schemas.progress
    if (!schema || schema.type !== "status") return undefined
    return schema.options?.find((option) => option.name === PROGRESS_DONE)?.id
  }, [schemas.progress])

  // Ticked tasks linger for a moment, struck through, then leave; Notion's own update follows.
  const [closing, setClosing] = useState<ReadonlySet<string>>(new Set())
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [notice, setNotice] = useState("")
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const say = useCallback((message: string) => {
    setNotice(message)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(""), 6000)
  }, [])

  const photoSettled = useCallback(
    (shown: boolean) => {
      setShifting(false)
      // A pool photograph that won't load sends the page back to its own set, quietly.
      if (!shown) setPoolBroken(true)
    },
    []
  )

  // Fetch the photograph the button would show next, so the change is quick when it is asked for.
  const upcoming = pick(1)
  useEffect(() => {
    const wait = setTimeout(() => {
      void upcoming
        .load()
        .then((module) => {
          new Image().src = module.default
        })
        .catch(() => undefined)
    }, 1500)
    return () => clearTimeout(wait)
  }, [upcoming])

  const tick = useCallback(
    (task: PageTask) => {
      if (!doneOptionId) return
      const without = (set: ReadonlySet<string>) => new Set([...set].filter((id) => id !== task.id))
      setClosing((set) => new Set(set).add(task.id))
      const leave = setTimeout(() => setHidden((set) => new Set(set).add(task.id)), 900)
      void task.row.update({ properties: { progress: { type: "status", status: { id: doneOptionId } } } }).then((result) => {
        if (result.status === "success") return
        clearTimeout(leave)
        setClosing(without)
        setHidden(without)
        say(`Couldn't mark that as done. ${result.error.message}`)
      })
    },
    [doneOptionId, say]
  )

  const day = useMemo(() => {
    const tasks = toTasks(rows).filter((task) => !hidden.has(task.id))
    return planDay(tasks, today)
  }, [rows, hidden, today])

  const centre = day.today.slice(0, CENTRE_LIMIT)
  const overflow = day.today.slice(CENTRE_LIMIT)
  // With nothing pinned to today, the first of the week's list is offered as the next thing.
  const nextUp = centre.length === 0 ? day.week.slice(0, 1) : []
  const listed = [...overflow, ...day.week.slice(nextUp.length)]
  const summary = daySummary(day, isLoading)

  const [panelOpen, setPanelOpen] = useState(readPanelOpen)
  const togglePanel = () => {
    setPanelOpen((open) => {
      try {
        localStorage.setItem(PANEL_KEY, open ? "0" : "1")
      } catch {
        // The panel still opens; it just won't be remembered.
      }
      return !open
    })
  }

  const line = (task: PageTask) => (
    <TaskLine key={task.id} task={task} today={today} closing={closing.has(task.id)} canTick={doneOptionId !== undefined} onTick={tick} />
  )

  const outlookLine = weather ? outlook(weather.sky, weather.hours) : ""

  return (
    <main className={`daybreak band-${band}`}>
      {waitingForPool ? <div className="backdrop" aria-hidden="true" /> : <Backdrop photo={photo} onSettled={photoSettled} />}

      <header className="top">
        <div className="mark" style={{ color: photo.ink }}>
          <Logo className="mark-logo" />
        </div>
        <Menus year={now.getFullYear()} onNotice={say} />
        {weather && (
          <div className="weather" aria-label={`Weather in ${PLACE.name}`}>
            <div className="weather-now">
              <SkyIcon sky={weather.sky} isDay={weather.isDay} />
              <span className="weather-temp">{weather.temperature}°</span>
            </div>
            <div className="weather-words">
              {skyWord(weather.sky)} · {PLACE.name}
            </div>
            <div className="weather-detail">
              {outlookLine ? `${outlookLine} · ` : ""}
              {weather.low}° to {weather.high}°
            </div>
          </div>
        )}
      </header>

      {/* Tasks on the left, the time on the right: the middle of the photograph is left alone. */}
      <section className="middle">
        <div className="focus" aria-live="polite">
          {error && rows.length === 0 ? (
            <p className="focus-quiet">Your tasks aren't reachable just now.</p>
          ) : (
            <>
              {centre.length > 0 && (
                <>
                  <p className="label">Today</p>
                  <ul className="tasks">{centre.map(line)}</ul>
                  {overflow.length > 0 && (
                    <button type="button" className="more" onClick={() => !panelOpen && togglePanel()}>
                      and {overflow.length} more
                    </button>
                  )}
                </>
              )}
              {summary && <p className="focus-quiet">{summary}</p>}
              {nextUp.length > 0 && (
                <>
                  <p className="label">Next up</p>
                  <ul className="tasks">{nextUp.map(line)}</ul>
                </>
              )}
            </>
          )}
        </div>

        <div className="time">
          <p className="date">{longDate(now)}</p>
          <h1 className="clock">{clock(now)}</h1>
          <p className="greeting">
            {greeting(minutes)}
            {name ? `, ${name}` : ""}.
          </p>
        </div>
      </section>

      <footer className="bottom">
        {/* Nothing sits bottom right: Notion puts its AI button there. */}
        <div className="corner">
          <div className="week">
            {panelOpen && (
              <div className="panel" role="region" aria-label="This week">
                {listed.length > 0 ? (
                  <ul className="tasks">{listed.map(line)}</ul>
                ) : (
                  <p className="panel-empty">{isLoading ? "Fetching your week…" : "Nothing else this week."}</p>
                )}
                {day.inbox > 0 && (
                  <p className="panel-foot">
                    {day.inbox} waiting in your Inbox
                  </p>
                )}
              </div>
            )}
            <button type="button" className="week-toggle" aria-expanded={panelOpen} onClick={togglePanel}>
              This week
              <span className="week-count">{listed.length}</span>
              <ChevronIcon up={!panelOpen} />
            </button>
          </div>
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
        </div>

        <p className="word" lang="zh-Hans" title="Word of the day">
          <span className="word-hanzi">{word.hanzi}</span>
          <span className="word-gloss" lang="en">
            {word.pinyin} · {word.meaning}
          </span>
        </p>
      </footer>

      {notice && (
        <div className="notice" role="alert">
          {notice}
        </div>
      )}
    </main>
  )
}
