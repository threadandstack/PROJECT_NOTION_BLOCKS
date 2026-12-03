import { useEffect, useState } from "react"
import { normaliseHex } from "./colour"
import type { Colour } from "./palette"

/** The select's value for "Other…", which opens a box to type a role of your own. */
const OTHER = "__other__"

export type ColourEdit = { name?: string; hex?: string; role?: string }

type Props = {
  colour: Colour
  duplicate: boolean
  /** The roles to offer: the standard ones, then any custom ones in use. */
  roles: string[]
  busy: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  onSave: (edit: ColourEdit) => void
  onMove: (direction: -1 | 1) => void
  onRemove: () => void
}

/**
 * One colour in edit mode. Each field saves when you leave it or press Enter,
 * as in a Notion table cell. A hex that isn't valid is never saved.
 */
export function ColourRow({ colour, duplicate, roles, busy, canMoveUp, canMoveDown, onSave, onMove, onRemove }: Props) {
  const [name, setName] = useState(colour.name)
  const [hex, setHex] = useState(colour.hex ?? colour.rawHex)
  const [role, setRole] = useState(colour.role)
  const [confirming, setConfirming] = useState(false)
  // Typing a role of one's own, after choosing "Other…".
  const [customRole, setCustomRole] = useState(false)

  // Follow the saved values when they change elsewhere (the table, another viewer).
  useEffect(() => setName(colour.name), [colour.name])
  useEffect(() => setHex(colour.hex ?? colour.rawHex), [colour.hex, colour.rawHex])
  useEffect(() => setRole(colour.role), [colour.role])

  const preview = normaliseHex(hex)
  const hexError = hex.trim() && !preview ? "Use six hex digits, like #1026D6, or three, like #12D." : null

  function commitHex() {
    if (!preview) return
    setHex(preview)
    onSave({ hex: preview })
  }

  const onEnter = (commit: () => void) => (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault()
      commit()
      event.currentTarget.blur()
    }
  }

  const commitName = () => onSave({ name: name.trim() })
  const commitRole = () => {
    setCustomRole(false)
    if (role.trim() !== colour.role) onSave({ role: role.trim() })
  }

  function chooseRole(value: string) {
    if (value === OTHER) {
      setRole("")
      setCustomRole(true)
      return
    }
    setRole(value)
    if (value !== colour.role) onSave({ role: value })
  }

  return (
    <li className={`colour-row ${busy ? "is-busy" : ""}`}>
      <span
        className={`colour-row-swatch ${preview ? "" : "is-empty"}`}
        style={preview ? { background: preview } : undefined}
        aria-hidden="true"
      />
      <div className="colour-row-fields">
        <label className="field">
          <span className="field-label">Name</span>
          <input
            value={name}
            placeholder={colour.hex ?? "Name"}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={onEnter(commitName)}
          />
        </label>
        <label className="field field-hex">
          <span className="field-label">Hex</span>
          <input
            value={hex}
            spellCheck={false}
            aria-invalid={hexError ? true : undefined}
            disabled={busy}
            onChange={(event) => setHex(event.target.value)}
            onBlur={commitHex}
            onKeyDown={onEnter(commitHex)}
          />
        </label>
        <label className="field">
          <span className="field-label">Role</span>
          {customRole ? (
            <input
              value={role}
              placeholder="Your own role"
              autoFocus
              disabled={busy}
              onChange={(event) => setRole(event.target.value)}
              onBlur={commitRole}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setRole(colour.role)
                  setCustomRole(false)
                } else {
                  onEnter(commitRole)(event)
                }
              }}
            />
          ) : (
            <select value={role} disabled={busy} onChange={(event) => chooseRole(event.target.value)}>
              <option value="">No role</option>
              {(roles.includes(role) || !role ? roles : [...roles, role]).map((choice) => (
                <option key={choice} value={choice}>
                  {choice}
                </option>
              ))}
              <option value={OTHER}>Other…</option>
            </select>
          )}
        </label>
        {hexError ? <span className="field-error">{hexError}</span> : null}
        {duplicate ? <span className="tag">Duplicate of another colour</span> : null}
      </div>
      <div className="colour-row-actions">
        <button type="button" className="ghost-button" disabled={busy || !canMoveUp} onClick={() => onMove(-1)}>
          Move up
        </button>
        <button type="button" className="ghost-button" disabled={busy || !canMoveDown} onClick={() => onMove(1)}>
          Move down
        </button>
        <button
          type="button"
          className={`ghost-button danger ${confirming ? "is-confirming" : ""}`}
          disabled={busy}
          onBlur={() => setConfirming(false)}
          onClick={() => (confirming ? onRemove() : setConfirming(true))}
        >
          {confirming ? "Click again to remove" : "Remove"}
        </button>
      </div>
    </li>
  )
}
