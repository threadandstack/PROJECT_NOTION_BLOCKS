import { getViewer } from "@notionhq/custom-blocks/users"
import type { CSSProperties } from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { CalEvent } from "./calendar"
import { eventNote, eventTime, isNow, planAgenda, toEvents } from "./calendar"
import type { Band, Step, Task } from "./day"
import {
  bandAt,
  clock,
  dateNote,
  dayOfYear,
  daySummary,
  firstName,
  greeting,
  isoDay,
  linesFor,
  longDate,
  minutesOf,
  nextStep,
  outlook,
  planDay,
  reopened,
  PROGRESS_STEPS,
  SCHEDULE_DONE,
  skyWord,
  stepOf,
  taskLimit,
  toTasks,
} from "./day"
import { ChevronIcon, KindIcon, ShiftIcon, SkyIcon, StatusIcon } from "./icons"
import type { ReaderItem } from "./Reader"
import { Reader } from "./Reader"
import { eventFacts } from "./facts"
import { fieldWrite, taskFields, type Choice, type Field, type FieldValue } from "./fields"
import type { OpenRow } from "./TopMenus"
import { Menus } from "./TopMenus"
import type { Photo } from "./photos"
import { evenPales, palesFor, paleVars, stageShare } from "./pales"
import { paleOf, photoFor, poolPhoto, UNSPLASH_HOME } from "./photos"
import { pickable, Picker } from "./Picker"
import { type Reading, readPicture } from "./shade"
import { settle, stamp, suits } from "./pool"
import type { Row, WriteResult } from "./rows"
import { openLink, useRows, useSchemasByKey } from "./rows"
import { PLACE, useWeather } from "./weather"
import { wordFor } from "./words"
import { Wordmark } from "./Wordmark"

const TASKS = "tasks"
const EVENTS = "events"
/** How many events sit above the tasks before the rest become "and 2 more". */
const EVENT_LIMIT = 4
/** A click on a task's circle waits this long before it is saved, so clicking through the steps saves once. */
const STEP_WAIT = 700
const PANEL_KEY = "daybreak-panel-open"
const SHIFT_KEY = "daybreak-photo-shift"
const PHOTOS = "photos"
/** How long the page waits for the photo database before showing a bundled photograph. */
const POOL_WAIT = 4000
const EVENT_SORTS = [{ key: "starts", direction: "ascending" as const }]
const BAND_NAMES: Record<Band, string> = { dawn: "Dawn", morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "Night" }

type PageTask = Task<Row>
type PageEvent = CalEvent<Row>

/** The height of the window, which decides how many lines the page has room for. */
function useWindowHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight)
  useEffect(() => {
    const read = () => setHeight(window.innerHeight)
    window.addEventListener("resize", read)
    return () => window.removeEventListener("resize", read)
  }, [])
  return height
}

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
  // The photograph read small, so the page can see how bright it is behind its words (shade.ts).
  const [reading, setReading] = useState<{ id: number; picture: Reading }>()
  const [windowShape, setWindowShape] = useState(() => window.innerWidth / Math.max(1, window.innerHeight))
  const [stage, setStage] = useState(() => stageShare(window.innerWidth))

  useEffect(() => {
    const measure = () => {
      setWindowShape(window.innerWidth / Math.max(1, window.innerHeight))
      setStage(stageShare(window.innerWidth))
    }
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  // Until the photograph has been read, or if it can't be, its one dominant colour stands in for it.
  const pales = useMemo(
    () => (reading?.id === photo.id ? palesFor(reading.picture, windowShape, stage) : evenPales(photo.pale ?? paleOf(photo.tone))),
    [reading, photo, windowShape, stage]
  )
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

  return (
    <div className="backdrop" style={{ backgroundColor: photo.tone, ...paleVars(pales) } as CSSProperties} aria-hidden="true">
      {layers.map((layer) => (
        <div key={layer.id} className="backdrop-photo" style={{ backgroundImage: `url(${layer.url})` }} />
      ))}
      <div className="backdrop-shade" />
    </div>
  )
}

function TaskLine({
  task,
  step,
  next,
  today,
  closing,
  canStep,
  onStep,
  onOpen,
}: {
  task: PageTask
  step: Step
  next: Step
  today: string
  closing: boolean
  canStep: boolean
  onStep: (task: PageTask, step: Step) => void
  onOpen: (task: PageTask) => void
}) {
  const note = dateNote(task, today)
  return (
    <li className={closing ? "task is-closing" : "task"} {...pickable(task.row, "task")}>
      <button
        type="button"
        className="task-step"
        aria-label={`“${task.title}” is ${step.toLowerCase()}. Mark it as ${next.toLowerCase()}`}
        title={`${step}. Click for ${next.toLowerCase()}`}
        disabled={!canStep || closing}
        onClick={() => onStep(task, next)}
      >
        <StatusIcon step={step} />
      </button>
      <button type="button" className="task-title" onClick={() => onOpen(task)}>
        {task.title}
      </button>
      {note && <span className={note.urgent ? "task-note is-urgent" : "task-note"}>{note.text}</span>}
    </li>
  )
}

function EventLine({ event, now, onOpen }: { event: PageEvent; now: Date; onOpen: (event: PageEvent) => void }) {
  const note = eventNote(event, now)
  return (
    <li className={isNow(event, now) ? "event is-now" : "event"}>
      <button type="button" className="event-line" onClick={() => onOpen(event)}>
        <span className="event-time">{eventTime(event)}</span>
        <span className="event-title">{event.title}</span>
        {note && <span className="task-note is-urgent">{note}</span>}
      </button>
    </li>
  )
}

export function App() {
  const now = useNow()
  const height = useWindowHeight()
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
    () =>
      poolQuery.rows
        .flatMap((row) => {
          const photo = poolPhoto(row.id, row.propertiesByKey)
          const chosen = row.propertiesByKey.chosen
          // A photograph too dark for this part of the day is left out, on every Daybreak page alike.
          const colour = row.propertiesByKey.colour
          if (!suits(typeof colour === "string" ? colour : undefined, band)) return []
          return photo ? [{ photo, row, chosen: typeof chosen === "string" ? chosen : undefined }] : []
        })
        .sort((one, other) => one.photo.id - other.photo.id),
    [poolQuery.rows, band]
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
  // Which of the pool: the one chosen last today on any Daybreak page, else the day's own (see pool.ts).
  const [mine, setMine] = useState<{ scope: string; id: number; at: number } | undefined>()
  const place = usePool ? settle(pool, now, dayOfYear(now), mine?.scope === scope ? mine : undefined) : 0
  const pick = useCallback(
    (step: number) => (usePool ? pool[(place + step) % pool.length].photo : photoFor(band, dayOfYear(now) + shiftBy + step)),
    [usePool, pool, place, shiftBy, band, now]
  )
  const photo = pick(0)
  // Until the new photograph is on screen the button turns, so a click is never met with nothing.
  const [shifting, setShifting] = useState(false)
  const nextPhoto = () => {
    if (usePool) {
      if (pool.length < 2) return
      // Shown here at once, and written to the row so every other Daybreak page follows.
      const next = pool[(place + 1) % pool.length]
      setShifting(true)
      const at = Math.max(stamp(pool, new Date()), mine?.scope === scope ? mine.at + 60000 : 0)
      setMine({ scope, id: next.photo.id, at })
      void next.row.update({ properties: { chosen: { type: "date", date: { start: new Date(at).toISOString() } } } }).then((saved) => {
        // Unsaved, the choice stays on this page only: say so, since the other pages won't follow.
        if (saved.status === "error") say(`This photograph is only showing here: the choice couldn't be saved for your other Daybreak pages. ${saved.error.message}`)
      })
      return
    }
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

  // The steps the database really has, and the option each one saves as.
  const stepIds = useMemo(() => {
    const ids = new Map<Step, string>()
    const schema = schemas.progress
    if (!schema || schema.type !== "status") return ids
    for (const step of PROGRESS_STEPS) {
      const id = schema.options?.find((option) => option.name === step)?.id
      if (id) ids.set(step, id)
    }
    return ids
  }, [schemas.progress])
  const steps = useMemo(() => PROGRESS_STEPS.filter((step) => stepIds.has(step)), [stepIds])

  // The options the database really has for the properties the reader can change.
  const choices = useMemo(() => {
    const of = (schema: (typeof schemas)[string]): Choice[] =>
      schema && (schema.type === "status" || schema.type === "select")
        ? (schema.options ?? []).flatMap((option) => (option.id && option.name ? [{ id: option.id, name: option.name }] : []))
        : []
    return { schedule: of(schemas.schedule), area: of(schemas.area) }
  }, [schemas.schedule, schemas.area])

  // A finished task lingers for a moment, struck through, then leaves; Notion's own update follows.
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

  // Steps chosen on the page but not yet back from Notion. The circle shows these at once.
  const [pending, setPending] = useState<ReadonlyMap<string, Step>>(new Map())
  const stepTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const setStep = useCallback(
    (task: PageTask, step: Step) => {
      const optionId = stepIds.get(step)
      if (!optionId) return
      const without = (set: ReadonlySet<string>) => new Set([...set].filter((id) => id !== task.id))
      setPending((map) => new Map(map).set(task.id, step))
      // Each click restarts the wait, so stepping through to Done saves once, as Done.
      clearTimeout(stepTimers.current.get(task.id))
      stepTimers.current.set(
        task.id,
        setTimeout(() => {
          stepTimers.current.delete(task.id)
          let leave: ReturnType<typeof setTimeout> | undefined
          if (step === "Done") {
            setClosing((set) => new Set(set).add(task.id))
            leave = setTimeout(() => setHidden((set) => new Set(set).add(task.id)), 900)
          }
          void task.row.update({ properties: { progress: { type: "status", status: { id: optionId } } } }).then((result) => {
            if (result.status === "success") return
            clearTimeout(leave)
            setClosing(without)
            setHidden(without)
            setPending((map) => new Map([...map].filter(([id]) => id !== task.id)))
            say(`Couldn't save that. ${result.error.message}`)
          })
        }, STEP_WAIT)
      )
    },
    [stepIds, say]
  )

  // Once Notion's own copy of a task agrees, the page stops holding its step.
  useEffect(() => {
    setPending((current) => {
      if (current.size === 0) return current
      const saved = new Map(rows.map((row) => [row.id, row.propertiesByKey.progress]))
      const next = new Map([...current].filter(([id, step]) => stepTimers.current.has(id) || saved.get(id) !== step))
      return next.size === current.size ? current : next
    })
  }, [rows])

  // A task marked done and then moved back, here or in Notion, returns to the page.
  useEffect(() => {
    const back = new Set(reopened([...closing, ...hidden], rows, pending))
    if (back.size === 0) return
    const without = (set: ReadonlySet<string>) => new Set([...set].filter((id) => !back.has(id)))
    setClosing(without)
    setHidden(without)
  }, [rows, pending, closing, hidden])

  const stepFor = useCallback(
    (id: string, fallback: string): Step => pending.get(id) ?? stepOf(String(rows.find((row) => row.id === id)?.propertiesByKey.progress ?? fallback)),
    [pending, rows]
  )

  // The reader: Daybreak's own way of opening a task, an event or a row from a menu.
  const [reading, setReading] = useState<(ReaderItem & { task?: PageTask }) | null>(null)
  const closeReader = useCallback(() => setReading(null), [])
  /** Opening the page itself puts the reader away, so it isn't waiting underneath. */
  const inNotion = useCallback(
    (row: Row) => async (): Promise<WriteResult> => {
      const result = await row.open()
      if (result.status === "success") setReading(null)
      return result
    },
    []
  )

  const openTask = useCallback(
    (task: PageTask) =>
      setReading({
        id: task.id,
        kind: "Task",
        title: task.title,
        // A task's details are its fields, which the reader reads live so they can be changed.
        facts: [],
        isTask: true,
        task,
        actions: [{ label: "Open in Notion", primary: true, run: inNotion(task.row) }],
      }),
    [inNotion]
  )

  // The task the reader has open, as Notion has it now rather than as it was when opened.
  const readingTask = useMemo(() => {
    const opened = reading?.task
    if (!opened) return undefined
    return toTasks(rows).find((task) => task.id === opened.id) ?? opened
  }, [reading, rows])
  const readingFields = useMemo(() => (readingTask ? taskFields(readingTask, today, choices) : []), [readingTask, today, choices])

  const saveField = useCallback(
    async (field: Field, value: FieldValue): Promise<WriteResult> => {
      const properties = fieldWrite(field, value)
      if (!readingTask || !properties) return { status: "error", error: { message: "That can't be saved from here." } }
      const result = await readingTask.row.update({ properties: properties as Parameters<Row["update"]>[0]["properties"] })
      if (result.status === "error") say(`Couldn't save that. ${result.error.message}`)
      return result
    },
    [readingTask, say]
  )

  const openEvent = useCallback((event: PageEvent) => {
    const { call, link } = event
    setReading({
      id: event.id,
      kind: "Event",
      title: event.title,
      facts: eventFacts(event, new Date()),
      actions: [
        ...(call ? [{ label: "Join the call", primary: true, run: () => openLink(call) }] : []),
        ...(link ? [{ label: "Open in Google Calendar", primary: !call, run: () => openLink(link) }] : []),
      ],
    })
  }, [])

  const openRow = useCallback<OpenRow>(
    (menu, row, title) => {
      if (menu.source === TASKS) return openTask(toTasks([row])[0])
      setReading({
        id: row.id,
        kind: menu.kind,
        title,
        facts: menu.facts(row.propertiesByKey),
        actions: [{ label: "Open in Notion", primary: true, run: inNotion(row) }],
      })
    },
    [openTask, inNotion]
  )

  // The calendar: what is left of today, or the start of tomorrow once today is over.
  const eventsQuery = useRows(EVENTS, { sorts: EVENT_SORTS, limit: 100 })
  const agenda = useMemo(() => planAgenda(toEvents(eventsQuery.rows), now, EVENT_LIMIT), [eventsQuery.rows, now])

  const day = useMemo(() => {
    const tasks = toTasks(rows).filter((task) => !hidden.has(task.id))
    return planDay(tasks, today)
  }, [rows, hidden, today])

  // Events take the lines they need; the tasks have the rest of the window's height.
  const limit = taskLimit(linesFor(height), agenda.shown.length)
  const centre = day.today.slice(0, limit)
  const overflow = day.today.slice(limit)
  // Room left under today's tasks goes to the rest of the week's list. Its label takes a line.
  const room = overflow.length > 0 ? 0 : limit - centre.length - (centre.length > 0 ? 1 : 0)
  const weekShown = day.week.slice(0, Math.max(0, room))
  const listed = [...overflow, ...day.week.slice(weekShown.length)]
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

  const line = (task: PageTask) => {
    const step = stepFor(task.id, task.progress)
    return (
      <TaskLine
        key={task.id}
        task={task}
        step={step}
        next={nextStep(step, steps)}
        today={today}
        closing={closing.has(task.id)}
        canStep={steps.length > 1}
        onStep={setStep}
        onOpen={openTask}
      />
    )
  }

  const outlookLine = weather ? outlook(weather.sky, weather.hours) : ""

  return (
    <main className={`daybreak band-${band}`}>
      {waitingForPool ? <div className="backdrop" aria-hidden="true" /> : <Backdrop photo={photo} onSettled={photoSettled} />}

      <header className="top">
        <div className="mark" style={{ color: photo.ink }}>
          <Wordmark className="mark-logo mark-word" />
        </div>
        <Menus year={now.getFullYear()} onNotice={say} onOpen={openRow} />
        {weather && (
          <div className="weather" aria-label={`Weather in ${PLACE.name}`}>
            <div className="weather-now">
              <SkyIcon sky={weather.sky} isDay={weather.isDay} />
              <span className="weather-temp">{weather.temperature}°</span>
            </div>
            <div className="weather-words">
              {/* The place is in the label for screen readers; on the page it would only repeat what he knows. */}
              {skyWord(weather.sky)}
            </div>
            <div className="weather-detail">
              {outlookLine ? `${outlookLine} · ` : ""}
              {weather.low}° to {weather.high}°
            </div>
          </div>
        )}
      </header>

      {/* The calendar and the tasks on the left, the time on the right: the middle of the photograph is left alone. */}
      <section className="middle">
        <div className="focus" aria-live="polite">
          {agenda.shown.length > 0 && (
            <div className="agenda">
              <h2 className="heading">
                <KindIcon name="calendar" />
                {agenda.label === "Tomorrow" ? "Tomorrow" : "Calendar"}
              </h2>
              <ul className="events">
                {agenda.shown.map((event) => (
                  <EventLine key={event.id} event={event} now={now} onOpen={openEvent} />
                ))}
              </ul>
              {agenda.more > 0 && <p className="events-more">and {agenda.more} more</p>}
            </div>
          )}
          {error && rows.length === 0 ? (
            <p className="focus-quiet">Your tasks can't be reached. Reload the page; if Notion asks, approve access again.</p>
          ) : (
            <>
              {centre.length > 0 && (
                <>
                  <h2 className="heading">
                    <KindIcon name="today" />
                    Today
                  </h2>
                  <ul className="tasks">{centre.map(line)}</ul>
                  {overflow.length > 0 && (
                    <button type="button" className="more" onClick={() => !panelOpen && togglePanel()}>
                      and {overflow.length} more
                    </button>
                  )}
                </>
              )}
              {summary && <p className="focus-quiet">{summary}</p>}
              {weekShown.length > 0 && (
                <>
                  <h2 className="heading">
                    <KindIcon name="week" />
                    This week
                  </h2>
                  <ul className="tasks">{weekShown.map(line)}</ul>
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
                  <p className={isLoading ? "panel-empty is-waiting" : "panel-empty"}>{isLoading ? "Fetching your week…" : "Nothing else this week."}</p>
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
              {/* A nought is not news: the count shows only when there is something to count. */}
              {listed.length > 0 && <span className="week-count">{listed.length}</span>}
              <ChevronIcon up={!panelOpen} />
            </button>
          </div>
          <button type="button" className={shifting ? "shift is-busy" : "shift"} onClick={nextPhoto} aria-label="Show another photograph" title="Another photograph">
            <ShiftIcon />
            {/* Shown only on a phone, where this stands in for the credit below. */}
            <span className="shift-name">{photo.author}</span>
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

      {reading && (
        <Reader
          item={reading}
          step={reading.task ? stepFor(reading.task.id, reading.task.progress) : undefined}
          steps={steps}
          fields={readingFields}
          onStep={(step) => reading.task && setStep(reading.task, step)}
          onField={saveField}
          onRename={
            reading.task
              ? async (title) => {
                  const result = await reading.task!.row.update({ properties: { title: { type: "title", title: [{ plainText: title }] } } as Parameters<Row["update"]>[0]["properties"] })
                  if (result.status === "error") say(`Couldn't rename that. ${result.error.message}`)
                  return result
                }
              : undefined
          }
          onClose={closeReader}
          onNotice={say}
        />
      )}

      <Picker onNotice={say} />

      {notice && (
        <div className="notice" role="alert">
          {notice}
        </div>
      )}
    </main>
  )
}
