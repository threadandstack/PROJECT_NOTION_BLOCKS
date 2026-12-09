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
