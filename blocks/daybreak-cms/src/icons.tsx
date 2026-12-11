const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const

export function ChevronIcon({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" {...stroke} strokeWidth={1.75}>
      <path d={up ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"} />
    </svg>
  )
}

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

/** The small marks under a mocked-up post. Plain shapes, not any network's own artwork. */
export function MockActions({ count }: { count: number }) {
  return (
    <div className="mock-actions" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className="mock-action" />
      ))}
    </div>
  )
}

/**
 * The page's own set of solid icons, one for each thing it counts. They are
 * drawn on one 20-unit grid with the same rounded corners, filled, not
 * outlined, and take the colour of the words beside them.
 */
const METRICS = {
  // An eye.
  impressions:
    "M10 4C5.6 4 2.4 7.5 1.3 9.4a1.2 1.2 0 0 0 0 1.2C2.4 12.5 5.6 16 10 16s7.6-3.5 8.7-5.4a1.2 1.2 0 0 0 0-1.2C17.6 7.5 14.4 4 10 4Zm0 9.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Zm0-2a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  // Three rising bars.
  engagement:
    "M3.9 10h1.7c.5 0 .9.4.9.9v5.2c0 .5-.4.9-.9.9H3.9a.9.9 0 0 1-.9-.9v-5.2c0-.5.4-.9.9-.9Zm5.25-4h1.7c.5 0 .9.4.9.9v9.2c0 .5-.4.9-.9.9h-1.7a.9.9 0 0 1-.9-.9V6.9c0-.5.4-.9.9-.9Zm5.25-3h1.7c.5 0 .9.4.9.9v12.2c0 .5-.4.9-.9.9h-1.7a.9.9 0 0 1-.9-.9V3.9c0-.5.4-.9.9-.9Z",
  // A heart.
  reactions: "M10 17.3 3.5 10.9a4.2 4.2 0 0 1 5.9-6l.6.6.6-.6a4.2 4.2 0 0 1 5.9 6L10 17.3Z",
  // A speech bubble.
  comments: "M4.5 3h11A2.5 2.5 0 0 1 18 5.5v6a2.5 2.5 0 0 1-2.5 2.5h-5.4l-4.3 3.4a.5.5 0 0 1-.8-.4V14h-.5A2.5 2.5 0 0 1 2 11.5v-6A2.5 2.5 0 0 1 4.5 3Z",
  // A pointer.
  clicks:
    "M4.3 2.8a.6.6 0 0 1 .9-.6l11.5 6.6a.6.6 0 0 1-.1 1.1l-4.5 1.4 2.5 4.4a.6.6 0 0 1-.2.8l-1.6.9a.6.6 0 0 1-.8-.2l-2.5-4.4-3.3 3.4a.6.6 0 0 1-1-.4L4.3 2.8Z",
  // Two arrows chasing each other.
  reposts:
    "M5 4.9h8V2.8c0-.4.4-.6.7-.3l3.5 3.1c.2.2.2.5 0 .7l-3.5 3.1c-.3.3-.7.1-.7-.3V7H7v2.6H5V4.9Zm10 10.2H7v2.1c0 .4-.4.6-.7.3l-3.5-3.1a.5.5 0 0 1 0-.7l3.5-3.1c.3-.3.7-.1.7.3V13h6v-2.6h2v4.7Z",
  // A paper plane.
  shares: "M2.4 8.6 16.8 2.9c.5-.2 1 .3.8.8l-5.8 14a.6.6 0 0 1-1.1 0l-2.5-5.9-5.8-2.1a.6.6 0 0 1 0-1.1Z",
  // A written page.
  posts:
    "M5.5 2h6.1c.3 0 .5.1.7.3l3.4 3.4c.2.2.3.4.3.7v9.1a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 3 15.5v-11A2.5 2.5 0 0 1 5.5 2Zm1 7.4a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-6Zm0 3.1a.75.75 0 0 0 0 1.5h4a.75.75 0 0 0 0-1.5h-4Z",
} as const

export type MetricName = keyof typeof METRICS

export function MetricIcon({ name, size = 16 }: { name: MetricName; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      <path d={METRICS[name]} />
    </svg>
  )
}
