import type { LineType } from "./doc"

export { LINE_OPTIONS, labelFor, matchOptions } from "./lineOptions"

/** Small glyphs for each type, drawn to Notion's 20px grid in the current text colour. */
export function LineTypeIcon({ type }: { type: LineType }) {
  const text = (content: string, size = 11, weight = 600) => (
    <text x="10" y="14" textAnchor="middle" fontSize={size} fontWeight={weight} fill="currentColor" fontFamily="inherit">
      {content}
    </text>
  )
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const }
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      {type === "p" ? text("Aa", 10, 500) : null}
      {type === "h1" ? text("H1") : null}
      {type === "h2" ? text("H2") : null}
      {type === "h3" ? text("H3") : null}
      {type === "bullet" ? (
        <>
          <circle cx="5" cy="6.5" r="1.4" fill="currentColor" />
          <circle cx="5" cy="13.5" r="1.4" fill="currentColor" />
          <path d="M9 6.5h7M9 13.5h7" {...stroke} />
        </>
      ) : null}
      {type === "number" ? (
        <>
          <text x="5" y="8.6" textAnchor="middle" fontSize="6.5" fontWeight="600" fill="currentColor">1</text>
          <text x="5" y="15.6" textAnchor="middle" fontSize="6.5" fontWeight="600" fill="currentColor">2</text>
          <path d="M9 6.5h7M9 13.5h7" {...stroke} />
        </>
      ) : null}
      {type === "todo" ? (
        <>
          <rect x="3.5" y="3.5" width="13" height="13" rx="2.5" {...stroke} />
          <path d="M6.8 10.2l2.3 2.3 4.2-4.8" {...stroke} strokeLinejoin="round" />
        </>
      ) : null}
    </svg>
  )
}
