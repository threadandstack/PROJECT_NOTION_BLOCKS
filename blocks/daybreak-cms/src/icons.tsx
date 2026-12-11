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
