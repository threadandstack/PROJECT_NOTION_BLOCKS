import type { Kind } from "./pieces"

/**
 * The page's icons: solid shapes on a 20-unit grid, in the colour of the
 * words beside them. The small marks inside controls (a plus, an arrow) are
 * plain lines, because a filled version of those is the same shape.
 */
const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const

export function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" {...stroke} strokeWidth={1.7}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  )
}

/** An arrow leaving a box: this opens somewhere else. */
export function OutIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" {...stroke} strokeWidth={1.5}>
      <path d="M6.5 3.5H3.5v9h9v-3M9 3.5h3.5V7M12.2 3.8 7.5 8.5" />
    </svg>
  )
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" {...stroke} strokeWidth={1.7}>
      <path d="M9.5 3.5 5 8l4.5 4.5" />
    </svg>
  )
}

/** Two arrows chasing round: step to another photograph. The one outline mark, as on Daybreak. */
export function ShiftIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" {...stroke} strokeWidth={1.5}>
      <path d="M13 6.5A5.2 5.2 0 0 0 3.6 5M3 9.5a5.2 5.2 0 0 0 9.4 1.5" />
      <path d="M3.4 2.6V5h2.4M12.6 13.4V11h-2.4" />
    </svg>
  )
}

const KIND_SHAPES: Record<Kind, string> = {
  // A sheet of paper with lines of writing cut out of it.
  blog: "M5.5 2.5h9A1.5 1.5 0 0 1 16 4v12a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 16V4a1.5 1.5 0 0 1 1.5-1.5Zm1.25 3.25a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Zm0 3.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5h-6.5Zm0 3.5a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 0-1.5h-3.5Z",
  // A terminal window with a prompt cut out of it.
  build: "M4 3.5h12A1.5 1.5 0 0 1 17.5 5v10a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15V5A1.5 1.5 0 0 1 4 3.5Zm1.72 3.72a.75.75 0 0 0 0 1.06L7.44 10l-1.72 1.72a.75.75 0 1 0 1.06 1.06l2.25-2.25a.75.75 0 0 0 0-1.06L6.78 7.22a.75.75 0 0 0-1.06 0Zm4.53 4.03a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 0-1.5h-3.5Z",
  // A ticket, notched at both ends, with a dashed tear line.
  event: "M4 4.5h12A1.5 1.5 0 0 1 17.5 6v1.75a2.25 2.25 0 0 0 0 4.5V14a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 14v-1.75a2.25 2.25 0 0 0 0-4.5V6A1.5 1.5 0 0 1 4 4.5Zm7.75 2.25a.75.75 0 0 0-.75.75v.5a.75.75 0 0 0 1.5 0v-.5a.75.75 0 0 0-.75-.75Zm0 3.25a.75.75 0 0 0-.75.75v.5a.75.75 0 0 0 1.5 0v-.5a.75.75 0 0 0-.75-.75Z",
}

/** Each kind of piece has one icon and keeps it everywhere. */
export function KindIcon({ kind, size = 16 }: { kind: Kind; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      <path d={KIND_SHAPES[kind]} />
    </svg>
  )
}

const solid = { fill: "currentColor", fillRule: "evenodd", clipRule: "evenodd" } as const

/** A framed picture: a photograph that shows in Notion. */
export function PictureIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" {...solid}>
      <path d="M4 3.5h12A1.5 1.5 0 0 1 17.5 5v10a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15V5A1.5 1.5 0 0 1 4 3.5Zm2.75 2.75a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM4.5 14.5h11l-3.6-5.1a.6.6 0 0 0-.98 0L8.6 12.6l-1.1-1.4a.6.6 0 0 0-.95 0L4.5 14.5Z" />
    </svg>
  )
}

/** A stack of rows: something kept in Notion, such as a database or a file. */
export function StackIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" {...solid}>
      <path d="M4 3.5h12A1.5 1.5 0 0 1 17.5 5v1.5A1.5 1.5 0 0 1 16 8H4a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 4 3.5Zm0 6h12a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15v-4A1.5 1.5 0 0 1 4 9.5Z" />
    </svg>
  )
}

/** A to-do box, ticked or not. */
export function TickBox({ checked, size = 16 }: { checked: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" {...solid}>
      {checked ? (
        <path d="M5.5 3h9A2.5 2.5 0 0 1 17 5.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 3 14.5v-9A2.5 2.5 0 0 1 5.5 3Zm8.28 4.72a.75.75 0 0 0-1.06 0L9 11.44 7.28 9.72a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.06 0l4.25-4.25a.75.75 0 0 0 0-1.06Z" />
      ) : (
        <path d="M5.5 3h9A2.5 2.5 0 0 1 17 5.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 3 14.5v-9A2.5 2.5 0 0 1 5.5 3Zm0 1.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-9Z" />
      )}
    </svg>
  )
}

const FIELD_SHAPES = {
  // A ring with a dot in it: where something stands.
  status: "M10 2.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Zm0 1.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z",
  // A tag: one of a few choices.
  select: "M3 4.5A1.5 1.5 0 0 1 4.5 3h5.38a1.5 1.5 0 0 1 1.06.44l5.62 5.62a1.5 1.5 0 0 1 0 2.12l-5.38 5.38a1.5 1.5 0 0 1-2.12 0L3.44 10.94A1.5 1.5 0 0 1 3 9.88V4.5Zm3.5 1a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z",
  // A calendar page.
  date: "M6.5 2.5a.75.75 0 0 1 .75.75V4h5.5v-.75a.75.75 0 0 1 1.5 0V4H15a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 15 17H5a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 5 4h.75v-.75a.75.75 0 0 1 .75-.75ZM5 8.5v7h10v-7H5Z",
  // A star: yes or no.
  check: "m10 2.5 2.3 4.7 5.2.75-3.75 3.65.9 5.15L10 14.3l-4.65 2.45.9-5.15L2.5 7.95l5.2-.75L10 2.5Z",
  // An arrow leaving a box: an address.
  url: "M5 3.5h5A.75.75 0 0 1 10 5H5v10h10v-5a.75.75 0 0 1 1.5 0v5a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V5A1.5 1.5 0 0 1 5 3.5Zm7.25 0h3.5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0V6.06l-4.47 4.47a.75.75 0 0 1-1.06-1.06L13.94 5h-1.69a.75.75 0 0 1 0-1.5Z",
  // Lines of words.
  text: "M4.25 5a.75.75 0 0 0 0 1.5h11.5a.75.75 0 0 0 0-1.5H4.25Zm0 4.25a.75.75 0 0 0 0 1.5h11.5a.75.75 0 0 0 0-1.5H4.25Zm0 4.25a.75.75 0 0 0 0 1.5h7a.75.75 0 0 0 0-1.5h-7Z",
} as const

/** What kind of detail this is, at a glance: a status, a choice, a date, a yes or no, an address, or words. */
export function FieldIcon({ type, size = 15 }: { type: "status" | "select" | "multi" | "date" | "check" | "url" | "text"; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" {...solid}>
      <path d={FIELD_SHAPES[type === "multi" ? "select" : type]} />
    </svg>
  )
}

/** Two sliders: the piece's details. */
export function DetailsIcon({ size = 15 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" {...solid}>
      <path d="M4.25 5.25a.75.75 0 0 0 0 1.5h5.1a2 2 0 0 0 3.8 0h2.6a.75.75 0 0 0 0-1.5h-2.6a2 2 0 0 0-3.8 0h-5.1Zm0 8a.75.75 0 0 0 0 1.5h2.1a2 2 0 0 0 3.8 0h5.6a.75.75 0 0 0 0-1.5h-5.6a2 2 0 0 0-3.8 0h-2.1Z" />
    </svg>
  )
}
