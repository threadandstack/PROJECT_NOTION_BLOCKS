/**
 * The page's icons: solid shapes on a 20 grid, drawn in the current text
 * colour, so a row or a heading can be found by its shape before it is read.
 */

const SHAPES = {
  // A list of things to do: three lines, each with its mark.
  tasks:
    "M4 4.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm4 .5h9a.75.75 0 0 1 0 1.5H8a.75.75 0 0 1 0-1.5ZM4 8.75a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm4 .5h9a.75.75 0 0 1 0 1.5H8a.75.75 0 0 1 0-1.5ZM4 13.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm4 .5h9a.75.75 0 0 1 0 1.5H8a.75.75 0 0 1 0-1.5Z",
  // A written page with its corner turned.
  doc: "M5.5 2.5A1.5 1.5 0 0 0 4 4v12a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 16V7.5h-3.5A1.5 1.5 0 0 1 11 6V2.5H5.5Zm7 .44V6h3.06L12.5 2.94ZM7 10.25h6a.75.75 0 0 1 0 1.5H7a.75.75 0 0 1 0-1.5Zm0 3h4a.75.75 0 0 1 0 1.5H7a.75.75 0 0 1 0-1.5Z",
  // A warning triangle.
  look: "M8.7 3.25c.58-1 2.02-1 2.6 0l6.5 11.25c.58 1-.14 2.25-1.3 2.25h-13c-1.16 0-1.88-1.25-1.3-2.25L8.7 3.25ZM10 7a.75.75 0 0 0-.75.75v3.5a.75.75 0 0 0 1.5 0v-3.5A.75.75 0 0 0 10 7Zm0 6.25a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z",
  // A ticked disc.
  done: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Zm3.93 5.63-4.5 4.6a.75.75 0 0 1-1.07 0l-2.27-2.3a.75.75 0 1 1 1.07-1.05l1.73 1.76 3.97-4.06a.75.75 0 1 1 1.07 1.05Z",
  // Three columns of different heights.
  board: "M3.5 3h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm5.5 0h2a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm5.5 0h2a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z",
  // A head and shoulders.
  person: "M10 2.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM3.5 16.2c0-3 2.9-5.2 6.5-5.2s6.5 2.2 6.5 5.2c0 .72-.58 1.3-1.3 1.3H4.8c-.72 0-1.3-.58-1.3-1.3Z",
  // Two heads.
  people: "M7 3.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm6.5 1a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM1.5 15.6c0-2.6 2.5-4.6 5.5-4.6s5.5 2 5.5 4.6c0 .5-.4.9-.9.9H2.4c-.5 0-.9-.4-.9-.9Zm12.4.9h3.7c.5 0 .9-.4.9-.9 0-2.2-2.1-4-4.6-4-.5 0-1 .07-1.44.2a5.6 5.6 0 0 1 1.44 4.7Z",
  // An envelope.
  mail: "M2.5 5.5A1.5 1.5 0 0 1 4 4h12a1.5 1.5 0 0 1 1.5 1.5v.36L10 10.4 2.5 5.86V5.5Zm0 2.1V14.5A1.5 1.5 0 0 0 4 16h12a1.5 1.5 0 0 0 1.5-1.5V7.6l-7.11 4.3a.75.75 0 0 1-.78 0L2.5 7.6Z",
  // A speech bubble.
  talk: "M4 3.5A1.5 1.5 0 0 0 2.5 5v7A1.5 1.5 0 0 0 4 13.5h1.5v2.6c0 .53.64.8 1.02.42L9.56 13.5H16a1.5 1.5 0 0 0 1.5-1.5V5A1.5 1.5 0 0 0 16 3.5H4Z",
  // A handset.
  phone: "M5.2 2.5c-.9 0-1.7.7-1.7 1.6 0 7.4 5 12.4 12.4 12.4.9 0 1.6-.8 1.6-1.7v-1.9a1 1 0 0 0-.7-.95l-2.9-.9a1 1 0 0 0-1 .25l-1.1 1.1a8 8 0 0 1-3.2-3.2l1.1-1.1a1 1 0 0 0 .25-1l-.9-2.9a1 1 0 0 0-.95-.7H5.2Z",
  // A building.
  company: "M4.5 2.5A1.5 1.5 0 0 0 3 4v13.5h5v-3h4v3h5V8a1.5 1.5 0 0 0-1.5-1.5H12V4a1.5 1.5 0 0 0-1.5-1.5h-6ZM6 5.5h1.5V7H6V5.5Zm3 0h1.5V7H9V5.5ZM6 8.5h1.5V10H6V8.5Zm3 0h1.5V10H9V8.5Zm4 1h1.5V11H13V9.5ZM6 11.5h1.5V13H6v-1.5Zm3 0h1.5V13H9v-1.5Zm4 1h1.5V14H13v-1.5Z",
  // A clock.
  clock: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Zm.75 3.75a.75.75 0 0 0-1.5 0V10c0 .2.08.39.22.53l2.5 2.5a.75.75 0 1 0 1.06-1.06l-2.28-2.28V6.25Z",
  // A page of a calendar, with its two rings.
  calendar: "M6.5 1.75a.75.75 0 0 1 .75.75v1h5.5v-1a.75.75 0 0 1 1.5 0v1H15A2.5 2.5 0 0 1 17.5 6v9a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 15V6A2.5 2.5 0 0 1 5 3.5h.75v-1a.75.75 0 0 1 .75-.75ZM4.5 8.5V15c0 .28.22.5.5.5h10a.5.5 0 0 0 .5-.5V8.5h-11Z",
  // A coin.
  worth: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Zm.9 3.6c1.3 0 2.2.7 2.5 1.8a.7.7 0 0 1-1.36.36c-.13-.5-.5-.76-1.14-.76-.8 0-1.3.5-1.3 1.3v.45h1.9a.7.7 0 0 1 0 1.4H9.6v.5c0 .44-.1.84-.3 1.2h3.3a.7.7 0 0 1 0 1.4H7.5a.7.7 0 0 1-.3-1.33c.6-.28 1-.7 1-1.27v-.5h-.5a.7.7 0 0 1 0-1.4h.5V9.8c0-1.6 1.1-2.7 2.7-2.7Z",
  // A pencilled note.
  note: "M5 2.5A1.5 1.5 0 0 0 3.5 4v12A1.5 1.5 0 0 0 5 17.5h10a1.5 1.5 0 0 0 1.5-1.5V7.6c0-.4-.16-.78-.44-1.06l-3.1-3.1a1.5 1.5 0 0 0-1.06-.44H5Zm1.75 6.25h6.5a.75.75 0 0 1 0 1.5h-6.5a.75.75 0 0 1 0-1.5Zm0 3h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5Z",
  // A magnifying glass.
  search: "M8.75 2.5a6.25 6.25 0 1 0 3.74 11.26l3.38 3.37a.87.87 0 1 0 1.23-1.23l-3.37-3.38A6.25 6.25 0 0 0 8.75 2.5Zm-4.5 6.25a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0Z",
  // A badge.
  role: "M7.5 2.5A1.5 1.5 0 0 0 6 4v1H4a1.5 1.5 0 0 0-1.5 1.5v9A1.5 1.5 0 0 0 4 17h12a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 16 5h-2V4a1.5 1.5 0 0 0-1.5-1.5h-5ZM7.5 5V4h5v1h-5Z",
  // A chain link.
  link: "M11.3 4.1a3.25 3.25 0 0 1 4.6 4.6l-2.2 2.2a3.25 3.25 0 0 1-4.6 0 .8.8 0 1 1 1.13-1.13c.65.65 1.7.65 2.34 0l2.2-2.2a1.65 1.65 0 0 0-2.34-2.34l-.7.7a.8.8 0 1 1-1.13-1.13l.7-.7ZM6.3 9.1a3.25 3.25 0 0 1 4.6 0 .8.8 0 1 1-1.13 1.13 1.65 1.65 0 0 0-2.34 0l-2.2 2.2a1.65 1.65 0 0 0 2.34 2.34l.7-.7a.8.8 0 1 1 1.13 1.13l-.7.7a3.25 3.25 0 0 1-4.6-4.6l2.2-2.2Z",
} as const

export type IconName = keyof typeof SHAPES

export function Icon({ name, size = 15 }: { name: IconName; size?: number }) {
  return (
    <svg className="section-icon" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
      <path d={SHAPES[name]} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />
    </svg>
  )
}

/** The mark for a kind of contact: an envelope for email, a calendar for a meeting, a bubble for the rest. */
export const channelIcon = (channel: string): IconName => (channel === "Email" || channel === "Newsletter" ? "mail" : channel === "Meeting" ? "calendar" : "talk")

export function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  )
}

/** A small arrow that leads on to a fuller view. */
export function GoIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** An arrow back to where you came from. */
export function BackIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M10 3.5 5.5 8 10 12.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
export function ShiftIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 6.5A5.2 5.2 0 0 0 3.6 5M3 9.5a5.2 5.2 0 0 0 9.4 1.5" />
      <path d="M3.4 2.6V5h2.4M12.6 13.4V11h-2.4" />
    </svg>
  )
}
