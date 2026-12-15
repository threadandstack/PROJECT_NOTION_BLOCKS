import type { NotionPagePropertyWrite } from "@notionhq/custom-blocks/pages"
import type { CSSProperties } from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { shadeOf } from "./backdrop"
import { DealCard, PersonCard } from "./Card"
import { COMPANY_LIMIT, DEAL_LIMIT, DOC_LIMIT, MEETING_LIMIT, PERSON_LIMIT, QUIET_DAYS, TASK_LIMIT, TOUCH_LIMIT } from "./config"
import type { Deal, Person, Task } from "./crm"
import { bookOf, dealName, FIRST_STAGE, glanceOf, isOver, money, planBoard, settled, STAGES, taskName, toCompanies, toDeals, toDocs, toMeetings, toPeople, toTasks, toTouches, withStages } from "./crm"
import { Home } from "./Home"
import { PlusIcon, ShiftIcon } from "./icons"
import { prefersStill } from "./motion"
import { People } from "./People"
import type { Photo } from "./photos"
import { BAND_NAMES, bandAt, dayOfYear, minutesOf, paleOf, photoFor, poolPhoto, UNSPLASH_HOME } from "./photos"
import { Picker } from "./Picker"
import { Pipeline } from "./Pipeline"
import { settle, stamp, suits } from "./pool"
import type { Row } from "./rows"
import { addRow, openLink, useRows, useSchemasByKey } from "./rows"
import type { Reading } from "./shade"
import { lightOf, readPicture } from "./shade"
import { LOADING_GRACE, quietFor } from "./states"
import { useSun } from "./sun"
import { Wordmark } from "./Wordmark"

const NEWEST_FIRST = [{ key: "date", direction: "descending" as const }]

/** What fills the page. The first three are places to go; the last two are reached from them. */
type View = "home" | "pipeline" | "people" | "person" | "deal"

const PLACES: { view: View; label: string }[] = [
  { view: "home", label: "Home" },
  { view: "pipeline", label: "Pipeline" },
  { view: "people", label: "People" },
]

const BACK: Record<View, string> = { home: "Home", pipeline: "Pipeline", people: "People", person: "Back", deal: "Back" }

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
  // Counts presses of "New deal", so the board opens its first column for a name each time.
  const [asking, setAsking] = useState(0)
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


  const dealRows = useRows("deals", { limit: DEAL_LIMIT })
  const personRows = useRows("contacts", { limit: PERSON_LIMIT })
  const companyRows = useRows("companies", { limit: COMPANY_LIMIT })
  const touchRows = useRows("activity", { sorts: NEWEST_FIRST, limit: TOUCH_LIMIT })
  // The work around a deal. Any of these left unbound, or refused, reads as empty: the rest of the page is unharmed.
  const meetingRows = useRows("meetings", { sorts: NEWEST_FIRST, limit: MEETING_LIMIT })
  const taskRows = useRows("tasks", { limit: TASK_LIMIT })
  const documentRows = useRows("documents", { limit: DOC_LIMIT })
  const proposalRows = useRows("proposals", { limit: DOC_LIMIT })
  const dealSchemas = useSchemasByKey("deals")
  const personSchemas = useSchemasByKey("contacts")
  const taskSchemas = useSchemasByKey("tasks")

  const deals = useMemo(() => toDeals(dealRows.rows), [dealRows.rows])
  // A card moved on the board shows in its new column at once; `moved` holds the move until Notion answers.
  const [moved, setMoved] = useState<Record<string, string>>({})
  useEffect(() => {
    const done = settled(deals, moved)
    if (done.length === 0) return
    setMoved((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !done.includes(id))))
  }, [deals, moved])
  const people = useMemo(() => toPeople(personRows.rows), [personRows.rows])
  const companies = useMemo(() => toCompanies(companyRows.rows), [companyRows.rows])
  const touches = useMemo(() => toTouches(touchRows.rows), [touchRows.rows])
  const work = useMemo(
    () => ({ meetings: toMeetings(meetingRows.rows), tasks: toTasks(taskRows.rows), docs: toDocs(documentRows.rows, proposalRows.rows) }),
    [meetingRows.rows, taskRows.rows, documentRows.rows, proposalRows.rows]
  )
  const book = useMemo(() => bookOf(withStages(deals, moved), people, companies, touches, work), [deals, moved, people, companies, touches, work])

  // A stage or a lifecycle is usually a status column; where it is a select, it is written as one.
  const writeAs =
    (schema: unknown) =>
    (name: string): NotionPagePropertyWrite =>
      (schema as { type?: string } | undefined)?.type === "select" ? { type: "select", select: { name } } : { type: "status", status: { name } }
  const stageWrite = writeAs(dealSchemas.stage)
  const lifecycleWrite = writeAs(personSchemas.lifecycle)
  const optionsOf = (schema: unknown): string[] => ((schema as { options?: readonly { name?: string }[] } | undefined)?.options ?? []).flatMap((option) => (option.name ? [option.name] : []))
  // The stages the page knows, in its order, then any the database has that it doesn't.
  const stages = useMemo(() => {
    const names = optionsOf(dealSchemas.stage)
    const known = STAGES.filter((stage) => names.length === 0 || names.includes(stage.name)).map((stage) => ({ name: stage.name as string, label: stage.label as string }))
    return [...known, ...names.filter((name) => !STAGES.some((stage) => stage.name === name)).map((name) => ({ name, label: name }))]
  }, [dealSchemas.stage])
  const lifecycles = useMemo(() => optionsOf(personSchemas.lifecycle), [personSchemas.lifecycle])
  // What a tick writes: the database's own word for done, and for not yet.
  const progressWrite = writeAs(taskSchemas.progress)
  const progressNames = optionsOf(taskSchemas.progress)
  const doneName = progressNames.find((name) => name.toLowerCase() === "done") ?? progressNames.find(isOver) ?? "Done"
  const openName = progressNames.find((name) => !isOver(name)) ?? "Not started"

  const [view, setView] = useState<View>("home")
  // The person or deal that is open, and the views walked through to reach it.
  const [open, setOpen] = useState<string | null>(null)
  const [trail, setTrail] = useState<{ view: View; open: string | null }[]>([])
  const [closed, setClosed] = useState(false)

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
      setTrail([])
      setOpen(null)
      setView(next)
    })
  const show = (kind: "person" | "deal", id: string) =>
    change(() => {
      setTrail((current) => [...current, { view, open }])
      setOpen(id)
      setView(kind)
    })
  const back = () =>
    change(() => {
      const last = trail[trail.length - 1] ?? { view: "home" as View, open: null }
      setTrail((current) => current.slice(0, -1))
      setOpen(last.open)
      setView(last.view)
    })
  const backLabel = BACK[trail[trail.length - 1]?.view ?? "home"]

  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const dealsLate = useLate(dealRows.isLoading)
  const quiet = quietFor(
    { loading: dealRows.isLoading, late: dealsLate, failed: Boolean(dealRows.error), have: deals.length > 0 },
    { fetching: "Fetching your deals…", failed: "Your deals can't be read. Reload this page, or approve its access again in Notion." }
  )
  const peopleLate = useLate(personRows.isLoading)
  const peopleQuiet = quietFor(
    { loading: personRows.isLoading, late: peopleLate, failed: Boolean(personRows.error), have: people.length > 0 },
    { fetching: "Fetching your people…", failed: "Your contacts can't be read. Reload this page, or approve its access again in Notion." }
  )

  const openUrl = async (url: string) => {
    if (!url) return
    const opened = await openLink(url)
    if (opened.status === "error") setNotice(`Couldn't open that. ${opened.error.message}`)
  }
  const openRow = async (row: Row) => {
    const opened = await row.open()
    if (opened.status === "error") setNotice(`Couldn't open that. ${opened.error.message}`)
  }
  const failure = (thrown: unknown) => ({ status: "error", error: { message: thrown instanceof Error ? thrown.message : String(thrown) } }) as const

  /** Put deals in another stage. One that Notion refuses goes back, and the page says so. */
  const moveTo = (moving: readonly Deal<Row>[], stage: string) => {
    setMoved((current) => ({ ...current, ...Object.fromEntries(moving.map((deal) => [deal.id, stage])) }))
    for (const deal of moving) {
      void deal.row
        .update({ properties: { stage: stageWrite(stage) } })
        .catch(failure)
        .then((saved) => {
          if (saved.status !== "error") return
          setMoved((current) => {
            const { [deal.id]: _undone, ...rest } = current
            return rest
          })
          setNotice(`“${dealName(deal)}” couldn't be moved, and is back where it was. ${saved.error.message}`)
        })
    }
  }
  const addDeal = async (name: string, stage: string, person?: Person<Row>): Promise<boolean> => {
    const made = await addRow("deals", {
      title: { type: "title", title: [{ plainText: name }] },
      stage: stageWrite(stage),
      ...(person ? { contacts: { type: "relation" as const, relation: [{ id: person.row.id }] } } : {}),
    }).catch(failure)
    if (made.status === "error") {
      setNotice(`Couldn't add the deal. ${made.error.message}`)
      return false
    }
    return true
  }
  /** Tick a task, or take the tick off. One Notion refuses is said so, and the page puts it back as it was. */
  const tickTask = async (task: Task<Row>, done: boolean): Promise<boolean> => {
    const saved = await task.row.update({ properties: { progress: progressWrite(done ? doneName : openName) } }).catch(failure)
    if (saved.status === "error") setNotice(`“${taskName(task)}” wasn't changed. ${saved.error.message}`)
    return saved.status !== "error"
  }
  const addTask = async (name: string, deal: Deal<Row>): Promise<boolean> => {
    const made = await addRow("tasks", { title: { type: "title", title: [{ plainText: name }] }, deal: { type: "relation" as const, relation: [{ id: deal.row.id }] } }).catch(failure)
    if (made.status === "error") setNotice(`Couldn't add the task. ${made.error.message}`)
    return made.status !== "error"
  }
  const addPerson = async (name: string): Promise<boolean> => {
    const made = await addRow("contacts", { title: { type: "title", title: [{ plainText: name }] } }).catch(failure)
    if (made.status === "error") {
      setNotice(`Couldn't add them. ${made.error.message}`)
      return false
    }
    return true
  }

  const openPerson = view === "person" && open ? book.person.get(open) : undefined
  const openDeal = view === "deal" && open ? book.deal.get(open) : undefined
  // Someone or something that was open and has since been deleted: go back to where you were.
  useEffect(() => {
    if ((view === "person" && !openPerson && !personRows.isLoading) || (view === "deal" && !openDeal && !dealRows.isLoading)) back()
  }, [view, openPerson, openDeal, personRows.isLoading, dealRows.isLoading])

  const glance = useMemo(() => glanceOf(book, now, QUIET_DAYS), [book, now])
  const columns = useMemo(() => planBoard(book.deals, closed), [book.deals, closed])
  const lit: View = view === "person" ? "people" : view === "deal" ? "pipeline" : view

  return (
    <div className="daybreak content hearth">
      {waitingForPool ? <div className="backdrop" aria-hidden="true" /> : <Backdrop photo={photo} onSettled={photoSettled} />}

      <header className="top">
        <button type="button" className="mark" aria-label="Home" onClick={() => go("home")}>
          <Wordmark className="mark-logo mark-word" />
        </button>

        <nav className="menus" aria-label="Views">
          <button
            type="button"
            className="menu-button is-new"
            onClick={() =>
              change(() => {
                setTrail([])
                setOpen(null)
                setClosed(false)
                setAsking((count) => count + 1)
                setView("pipeline")
              })
            }
          >
            <PlusIcon /> New deal
          </button>
          {PLACES.map((place) => (
            <button key={place.view} type="button" className={lit === place.view ? "menu-button is-open" : "menu-button"} aria-current={lit === place.view ? "page" : undefined} onClick={() => go(place.view)}>
              {place.label}
            </button>
          ))}
        </nav>

        {/* Where Daybreak has the weather: the pipeline in three figures. Press it for the board. */}
        {glance.open > 0 && (
          <button type="button" className="figures" aria-label="Your open deals. Opens the pipeline." onClick={() => go("pipeline")}>
            <span className="figures-row">
              <span className="figure">
                <span className="figure-value">{glance.open}</span>
                <span className="figure-label">open</span>
              </span>
              {glance.worth > 0 && (
                <span className="figure">
                  <span className="figure-value">{money(glance.worth)}</span>
                  <span className="figure-label">in play</span>
                </span>
              )}
              {glance.forecast > 0 && glance.forecast !== glance.worth && (
                <span className="figure">
                  <span className="figure-value">{money(glance.forecast)}</span>
                  <span className="figure-label">likely</span>
                </span>
              )}
            </span>
          </button>
        )}
      </header>

      <div className={leaving ? "dash-surface is-leaving" : "dash-surface"}>
        {view === "home" && <Home book={book} now={now} quiet={quiet} onDeal={(deal) => show("deal", deal.id)} onPerson={(person) => show("person", person.id)} onGo={go} onNewDeal={() => go("pipeline")} />}
        {view === "pipeline" && (
          <Pipeline
            key={asking}
            asking={asking > 0}
            book={book}
            columns={columns}
            closed={closed}
            now={now}
            quiet={quiet}
            onClosed={setClosed}
            onOpen={(deal) => show("deal", deal.id)}
            onMove={moveTo}
            onAdd={(name, stage) => addDeal(name, stage)}
          />
        )}
        {view === "people" && <People book={book} now={now} quiet={peopleQuiet} onOpen={(person) => show("person", person.id)} onAdd={addPerson} />}
        {openPerson && (
          <PersonCard
            key={openPerson.id}
            book={book}
            person={openPerson}
            now={now}
            lifecycles={lifecycles}
            statusWrite={lifecycleWrite}
            backLabel={backLabel}
            onBack={back}
            onDeal={(deal) => show("deal", deal.id)}
            onNewDeal={(person) => void addDeal(`${person.name || "New"} deal`, FIRST_STAGE, person)}
            onTick={tickTask}
            onLink={(url) => void openUrl(url)}
            onNotion={(row) => void openRow(row)}
          />
        )}
        {openDeal && (
          <DealCard
            key={openDeal.id}
            book={book}
            deal={openDeal}
            now={now}
            stages={stages}
            backLabel={backLabel}
            onBack={back}
            onStage={(deal, stage) => moveTo([deal], stage)}
            onPerson={(person) => show("person", person.id)}
            onTick={tickTask}
            onAddTask={addTask}
            onLink={(url) => void openUrl(url)}
            onNotion={(row) => void openRow(row)}
          />
        )}
      </div>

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
