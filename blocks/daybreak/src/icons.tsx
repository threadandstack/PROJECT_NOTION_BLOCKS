import type { Sky } from "./day"

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const

const CLOUD = "M7 18.5h9.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.6 11.6 3.5 3.5 0 0 0 7 18.5Z"
const HIGH_CLOUD = "M7 15.5h9.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.6 8.6 3.5 3.5 0 0 0 7 15.5Z"

/** A small line drawing of the sky. Decorative: the words beside it say the same thing. */
export function SkyIcon({ sky, isDay }: { sky: Sky; isDay: boolean }) {
  return (
    <svg className="sky-icon" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" {...stroke}>
      {sky === "clear" && isDay && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
        </>
      )}
      {sky === "clear" && !isDay && <path d="M19.5 14.2A7.5 7.5 0 0 1 9.8 4.5a7.5 7.5 0 1 0 9.7 9.7Z" />}
      {sky === "partly" && (
        <>
          {isDay ? (
            <path d="M9.2 6.6A3.6 3.6 0 0 1 15.9 8M12 2.5v1.3M6 4.6l.9.9M18 4.6l-.9.9" />
          ) : (
            <path d="M17.8 7.4a3.6 3.6 0 0 1-4.6-4.6 3.6 3.6 0 0 0 2.3 6.4" />
          )}
          <path d={CLOUD} />
        </>
      )}
      {sky === "cloud" && <path d={CLOUD} />}
      {sky === "fog" && (
        <>
          <path d={HIGH_CLOUD} />
          <path d="M5 18.5h14M7.5 21.5h9" />
        </>
      )}
      {sky === "drizzle" && (
        <>
          <path d={HIGH_CLOUD} />
          <path d="M9 18.5v1M12.5 18.5v1M16 18.5v1" />
        </>
      )}
      {sky === "rain" && (
        <>
          <path d={HIGH_CLOUD} />
          <path d="m9 18-1 3M12.7 18l-1 3M16.4 18l-1 3" />
        </>
      )}
      {sky === "snow" && (
        <>
          <path d={HIGH_CLOUD} />
          <path d="M8.5 19h.01M12 20.5h.01M15.5 19h.01M10 22h.01M14 22h.01" strokeWidth="2" />
        </>
      )}
      {sky === "storm" && (
        <>
          <path d={HIGH_CLOUD} />
          <path d="m12.5 16.5-2 3h3l-2 3" />
        </>
      )}
    </svg>
  )
}

/**
 * A task's circle, drawn the way Brendan's Tasks database marks each status
 * with a Notion icon: a dashed ring for not started, a ring with an eighth
 * filled while planning, three eighths filled in progress, and a full disc
 * with a tick when done. Drawn here because a block can't load Notion's own
 * icon files. The colour comes from the step's class in index.css.
 */
export function StatusIcon({ step }: { step: "Not started" | "Planning" | "In progress" | "Done" }) {
  const slug = step.toLowerCase().replace(" ", "-")
  const ring = { cx: 10, cy: 10, r: 6.5625, fill: "none", stroke: "currentColor", strokeWidth: 1.875 }
  return (
    <svg className={`status-icon is-${slug}`} viewBox="0 0 20 20" width="22" height="22" aria-hidden="true">
      {/* Eight dashes, one centred on each compass point. */}
      {step === "Not started" && <circle {...ring} strokeDasharray="3.9 1.254" strokeDashoffset="1.95" />}
      {step === "Planning" && (
        <>
          <circle {...ring} />
          <path d="M10 10V4.375a5.625 5.625 0 0 1 3.978 1.647Z" fill="currentColor" />
        </>
      )}
      {step === "In progress" && (
        <>
          <circle {...ring} />
          <path d="M10 10V4.375a5.625 5.625 0 0 1 3.978 9.603Z" fill="currentColor" />
        </>
      )}
      {step === "Done" && (
        <>
          <circle cx="10" cy="10" r="7.5" fill="currentColor" />
          <path className="status-tick" d="m6.3 9.75 2.76 2.75L14 7.55" fill="none" strokeWidth="1.9" />
        </>
      )}
    </svg>
  )
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" {...stroke} strokeWidth={1.6}>
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  )
}

export function ChevronIcon({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" {...stroke} strokeWidth={1.75}>
      <path d={up ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"} />
    </svg>
  )
}

/** Two arrows chasing each other: show a different photograph. */
export function ShiftIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" {...stroke} strokeWidth={1.5}>
      <path d="M13 6.5A5.2 5.2 0 0 0 3.6 5M3 9.5a5.2 5.2 0 0 0 9.4 1.5" />
      <path d="M3.4 2.6V5h2.4M12.6 13.4V11h-2.4" />
    </svg>
  )
}

export type KindName = "task" | "project" | "document" | "meeting" | "session" | "link" | "calendar" | "today" | "week"

const KIND_PATHS: Record<Exclude<KindName, "link">, string> = {
  // An empty box: something still to do. A tick here read as done.
  task: "M6.5 3h7A3.5 3.5 0 0 1 17 6.5v7a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 3 13.5v-7A3.5 3.5 0 0 1 6.5 3Zm0 2.25A1.25 1.25 0 0 0 5.25 6.5v7c0 .69.56 1.25 1.25 1.25h7c.69 0 1.25-.56 1.25-1.25v-7c0-.69-.56-1.25-1.25-1.25h-7Z",
  project: "M2.5 5.75C2.5 4.78 3.28 4 4.25 4h3.1c.46 0 .9.18 1.23.5l.9.87c.1.09.21.13.34.13h5.93c.97 0 1.75.78 1.75 1.75v7c0 .97-.78 1.75-1.75 1.75H4.25a1.75 1.75 0 0 1-1.75-1.75v-8.5Z",
  document: "M5.75 2.5C4.78 2.5 4 3.28 4 4.25v11.5c0 .97.78 1.75 1.75 1.75h8.5c.97 0 1.75-.78 1.75-1.75V7.6c0-.46-.18-.9-.51-1.24l-3.35-3.35a1.75 1.75 0 0 0-1.24-.51H5.75Zm1.5 7.25a.75.75 0 0 0 0 1.5h5.5a.75.75 0 0 0 0-1.5h-5.5Zm0 3a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 0-1.5h-3.5Z",
  meeting: "M4.25 3.5c-.97 0-1.75.78-1.75 1.75v7c0 .97.78 1.75 1.75 1.75H6v2.2c0 .5.6.76.97.42L9.9 14h5.85c.97 0 1.75-.78 1.75-1.75v-7c0-.97-.78-1.75-1.75-1.75H4.25Z",
  session: "M7.5 3C6.67 3 6 3.67 6 4.5V6H4.25C3.28 6 2.5 6.78 2.5 7.75v7c0 .97.78 1.75 1.75 1.75h11.5c.97 0 1.75-.78 1.75-1.75v-7C17.5 6.78 16.720 6 15.75 6H14V4.5c0-.83-.67-1.500-1.500-1.500h-5Zm5 3V4.5h-5V6h5Z",
  calendar: "M6.5 2.5c.41 0 .75.34.75.75V4h5.5v-.75a.75.75 0 0 1 1.5 0V4h.5c.97 0 1.75.78 1.75 1.75v9.5c0 .97-.78 1.75-1.75 1.75h-9.5a1.75 1.75 0 0 1-1.75-1.750v-9.500C3.500 4.780 4.280 4 5.250 4h.5v-.75c0-.41.34-.75.75-.75ZM5 8.5v6.75c0 .14.11.25.25.25h9.5c.14 0 .25-.11.25-.25V8.5H5Z",
  today: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  week: "M5.25 4C4.28 4 3.5 4.78 3.5 5.75v9.5c0 .97.78 1.75 1.75 1.75h9.5c.97 0 1.75-.78 1.75-1.75v-9.5C16.5 4.78 15.720 4 14.750 4h-9.500Zm1 4.750a.75.75 0 0 0 0 1.5h7.5a.75.75 0 0 0 0-1.5h-7.5Zm0 3a.75.75 0 0 0 0 1.500h4.500a.75.75 0 0 0 0-1.500h-4.500Z",
}

/**
 * What kind of thing a heading or a row is about: one solid shape each, on a
 * 20-unit grid, in the colour of the words beside it. Decorative: the words
 * say the same thing. The link is two lines, because a filled chain is a blob.
 */
export function KindIcon({ name, size = 16 }: { name: KindName; size?: number }) {
  if (name === "link") {
    return (
      <svg className="kind-icon" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" {...stroke} strokeWidth={1.9}>
        <path d="M8.6 11.4a3 3 0 0 0 4.24 0l2.3-2.3a3 3 0 0 0-4.240-4.240l-.800.800M11.400 8.600a3 3 0 0 0-4.240 0l-2.300 2.300a3 3 0 0 0 4.240 4.240l.800-.800" />
      </svg>
    )
  }
  return (
    <svg className="kind-icon" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
      <path d={KIND_PATHS[name]} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />
    </svg>
  )
}

/** The icon for a kind as the reader names it ("Task", "Setup session") or as a menu's source names it ("tasks", "sessions"). */
export function kindOf(word: string): KindName {
  const key = word.toLowerCase()
  if (key.startsWith("project")) return "project"
  if (key.startsWith("document")) return "document"
  if (key.startsWith("meeting")) return "meeting"
  if (key.includes("session")) return "session"
  if (key.startsWith("link")) return "link"
  if (key.startsWith("event") || key.startsWith("calendar")) return "calendar"
  return "task"
}
