import { useEffect, useMemo, useState } from "react"
import { parsePalette, textOn, type ParsedColour } from "./colour"
import { loadNames, suggestName } from "./names"

type Props = {
  /** The palette is empty, so this is the whole block. */
  first: boolean
  saving: boolean
  progress: string | null
  onSave: (colours: ParsedColour[]) => void
  onCancel?: () => void
}

const EXAMPLE = "Ink #0B1020\nIndigo #1026D6\nEmber #FF6A3D"

/**
 * Paste anything with hex codes in it and see the swatches before saving.
 * Names come from the paste where it has them, and from the bundled name list
 * where it doesn't.
 */
export function PasteBox({ first, saving, progress, onSave, onCancel }: Props) {
  const [text, setText] = useState("")
  const parsed = useMemo(() => parsePalette(text), [text])
  const [suggested, setSuggested] = useState<Record<string, string>>({})

  // Start loading names as soon as the box opens, so the preview can show them.
  useEffect(() => {
    void loadNames()
  }, [])

  useEffect(() => {
    let cancelled = false
    const unnamed = parsed.colours.filter((colour) => !colour.name && !(colour.hex in suggested))
    if (unnamed.length === 0) return
    void Promise.all(unnamed.map(async (colour) => [colour.hex, await suggestName(colour.hex)] as const)).then(
      (entries) => {
        if (!cancelled) setSuggested((current) => ({ ...current, ...Object.fromEntries(entries) }))
      }
    )
    return () => {
      cancelled = true
    }
  }, [parsed, suggested])

  const named = parsed.colours.map((colour) => ({ ...colour, name: colour.name || suggested[colour.hex] || "" }))
  const count = named.length

  return (
    <section className={`paste-box ${first ? "is-first" : ""}`} aria-label="Add colours">
      <label className="paste-label" htmlFor="paste-hex">
        {first ? "Paste hex codes to make a palette" : "Paste more hex codes"}
      </label>
      <textarea
        id="paste-hex"
        className="paste-input"
        rows={first ? 5 : 4}
        spellCheck={false}
        placeholder={EXAMPLE}
        value={text}
        disabled={saving}
        onChange={(event) => setText(event.target.value)}
      />
      <p className="field-note">
        Any text works: one per line, a list, or CSS. Words before a code become its name. Codes with no name are
        named for you, and you can rename them.
      </p>

      {count > 0 ? (
        <ul className="paste-preview" aria-label="Preview">
          {named.map((colour, index) => (
            <li key={`${colour.hex}-${index}`} className="paste-chip">
              <span className="paste-chip-swatch" style={{ background: colour.hex, color: textOn(colour.hex) }} />
              <span className="paste-chip-text">
                <span className="paste-chip-name">{colour.name || "Naming…"}</span>
                <span className="paste-chip-hex">{colour.hex}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {parsed.invalid.length > 0 ? (
        <p className="field-error">
          Not valid, so left out: {parsed.invalid.join(", ")}. A hex code has six digits (#1026D6) or three (#12D).
        </p>
      ) : null}

      <div className="paste-actions">
        <button
          type="button"
          className="primary-button"
          disabled={saving || count === 0}
          onClick={() => onSave(named)}
        >
          {saving ? (progress ? `Saving ${progress}…` : "Saving…") : count > 1 ? `Save ${count} colours` : "Save colour"}
        </button>
        {onCancel ? (
          <button type="button" className="ghost-button" disabled={saving} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </section>
  )
}
