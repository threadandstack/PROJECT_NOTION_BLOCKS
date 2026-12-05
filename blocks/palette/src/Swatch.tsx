import { useEffect, useState } from "react"
import { contrastSummary, formatColour, inkFor, type Format } from "./colour"
import type { Colour, Layout } from "./palette"
import { usePopoverSpace } from "./usePopoverSpace"

type Props = {
  colour: Colour & { hex: string }
  layout: Layout
  /** Where the swatch sits in the row, so Pill can shape its two ends. */
  index: number
  count: number
  showName: boolean
  showHex: boolean
  showContrast: boolean
  showRole: boolean
  container: HTMLElement | null
  onCopy: (format: Format) => void
}

const FORMATS: { value: Format; label: string }[] = [
  { value: "hex", label: "HEX" },
  { value: "rgb", label: "RGB" },
  { value: "hsl", label: "HSL" },
]

/**
 * One colour: the swatch, with its name and hex written inside it in a tint
 * of its own hue (see `inkFor`). Any of the text can be turned off, for a
 * palette that shows colour only. Clicking the swatch copies its hex; the small
 * button in its corner, shown on hover, copies RGB or HSL and shows any role
 * or usage note.
 */
export function Swatch({ colour, layout, index, count, showName, showHex, showContrast, showRole, container, onCopy }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuNode, setMenuNode] = useState<HTMLDivElement | null>(null)
  usePopoverSpace(container, menuOpen ? menuNode : null)

  const ink = inkFor(colour.hex)
  const contrast = contrastSummary(colour.hex)
  const name = colour.name || colour.hex
  const role = showRole && colour.role ? colour.role : ""
  const shownName = showName && colour.name ? colour.name : ""
  const hasLabel = Boolean(role || shownName || showHex || showContrast)
  const edge = count === 1 ? "is-first is-last" : index === 0 ? "is-first" : index === count - 1 ? "is-last" : ""

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false)
    window.addEventListener("keydown", close)
    return () => window.removeEventListener("keydown", close)
  }, [menuOpen])

  return (
    <li
      className={`tile tile-${layout} ${edge} ${menuOpen ? "is-menu-open" : ""}`}
      style={{ color: ink, ["--i" as string]: index, ["--n" as string]: count }}
    >
      <button
        type="button"
        className="tile-fill"
        style={{ background: colour.hex }}
        aria-label={`${name}, ${colour.hex}. Copy hex`}
        aria-describedby={colour.notes ? `tip-${colour.id}` : undefined}
        onClick={() => onCopy("hex")}
      >
        {hasLabel ? (
          <span className="tile-label">
            {role ? <span className="tile-role">{role}</span> : null}
            {shownName ? <span className="tile-name">{shownName}</span> : null}
            {showHex ? <span className="tile-hex">{colour.hex}</span> : null}
            {showContrast ? (
              <span className="tile-contrast">
                <ContrastMark against="white" ratio={contrast.white} passes={contrast.whitePasses} />
                <ContrastMark against="black" ratio={contrast.black} passes={contrast.blackPasses} />
              </span>
            ) : null}
          </span>
        ) : null}
      </button>

      {/* Shown at once on hover, unlike the browser's own tooltip, which waits. */}
      <span className="tile-tip" id={`tip-${colour.id}`} role="tooltip">
        <span className="tile-tip-main">Click to copy {colour.hex}</span>
        {colour.notes ? <span className="tile-tip-note">{colour.notes}</span> : null}
      </span>

      <button
        type="button"
        className="tile-more"
        aria-label={`More ways to copy ${name}`}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <MoreGlyph />
      </button>

      {menuOpen ? (
        <>
          <div className="menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <div ref={setMenuNode} className="menu tile-menu" role="menu">
            <p className="menu-heading">
              {name}
              {colour.role ? <span className="menu-role">{colour.role}</span> : null}
            </p>
            {FORMATS.map((format) => (
              <button
                key={format.value}
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  onCopy(format.value)
                  setMenuOpen(false)
                }}
              >
                <span className="menu-item-label">Copy {format.label}</span>
                <span className="menu-item-value">{formatColour(colour.hex, format.value)}</span>
              </button>
            ))}
            <div className="menu-contrast">
              <ContrastMark against="white" ratio={contrast.white} passes={contrast.whitePasses} long />
              <ContrastMark against="black" ratio={contrast.black} passes={contrast.blackPasses} long />
            </div>
            {colour.notes ? <p className="menu-note">{colour.notes}</p> : null}
          </div>
        </>
      ) : null}
    </li>
  )
}

/**
 * Contrast against white or black. A tick means it passes WCAG AA for body
 * text (4.5:1), so text in this colour on that background, or that colour of
 * text on this one, can be read.
 */
function ContrastMark({
  against,
  ratio,
  passes,
  long = false,
}: {
  against: "white" | "black"
  ratio: number
  passes: boolean
  long?: boolean
}) {
  const verdict = passes ? "passes AA" : "fails AA"
  return (
    <span
      className={`contrast ${passes ? "is-pass" : "is-fail"}`}
      title={`Contrast with ${against}: ${ratio}:1, ${verdict} for body text`}
    >
      <span className={`contrast-dot contrast-dot-${against}`} aria-hidden="true" />
      {long ? `With ${against} ${ratio}:1, ${verdict}` : `${ratio}`}
      {long ? null : <span aria-hidden="true">{passes ? " ✓" : " ✕"}</span>}
      {long ? null : <span className="visually-hidden">{` with ${against}, ${verdict}`}</span>}
    </span>
  )
}

function MoreGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <circle cx="3.5" cy="8" r="1.25" fill="currentColor" />
      <circle cx="8" cy="8" r="1.25" fill="currentColor" />
      <circle cx="12.5" cy="8" r="1.25" fill="currentColor" />
    </svg>
  )
}
