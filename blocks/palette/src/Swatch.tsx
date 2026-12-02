import { useEffect, useState } from "react"
import { contrastSummary, formatColour, textOn, type Format } from "./colour"
import type { Colour, Layout } from "./palette"
import { usePopoverSpace } from "./usePopoverSpace"

type Props = {
  colour: Colour & { hex: string }
  layout: Layout
  duplicate: boolean
  container: HTMLElement | null
  onCopy: (format: Format) => void
}

const FORMATS: { value: Format; label: string }[] = [
  { value: "hex", label: "HEX" },
  { value: "rgb", label: "RGB" },
  { value: "hsl", label: "HSL" },
]

/**
 * One colour. Clicking the colour copies its hex; the small menu beside the
 * name copies RGB or HSL and shows any usage note.
 */
export function Swatch({ colour, layout, duplicate, container, onCopy }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuNode, setMenuNode] = useState<HTMLDivElement | null>(null)
  usePopoverSpace(container, menuOpen ? menuNode : null)

  const ink = textOn(colour.hex)
  const contrast = contrastSummary(colour.hex)
  const name = colour.name || colour.hex

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false)
    window.addEventListener("keydown", close)
    return () => window.removeEventListener("keydown", close)
  }, [menuOpen])

  return (
    <li className={`tile tile-${layout}`}>
      <button
        type="button"
        className="tile-fill"
        style={{ background: colour.hex, color: ink }}
        title={colour.notes ? `${colour.notes}\n\nClick to copy ${colour.hex}` : `Click to copy ${colour.hex}`}
        aria-label={`${name}, ${colour.hex}. Copy hex`}
        onClick={() => onCopy("hex")}
      >
        {layout === "cards" ? <span className="tile-copy-hint">Copy</span> : null}
      </button>

      <div className="tile-meta">
        <div className="tile-name-row">
          <span className="tile-name">{name}</span>
          <button
            type="button"
            className="tile-more"
            aria-label={`More ways to copy ${name}`}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreGlyph />
          </button>
        </div>
        <span className="tile-hex">{colour.hex}</span>
        {colour.role ? <span className="tile-role">{colour.role}</span> : null}
        {layout === "cards" ? (
          <span className="tile-contrast">
            <ContrastMark against="white" ratio={contrast.white} passes={contrast.whitePasses} />
            <ContrastMark against="black" ratio={contrast.black} passes={contrast.blackPasses} />
          </span>
        ) : null}
        {duplicate ? <span className="tag">Duplicate</span> : null}
      </div>

      {menuOpen ? (
        <>
          <div className="menu-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <div ref={setMenuNode} className="menu tile-menu" role="menu">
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
