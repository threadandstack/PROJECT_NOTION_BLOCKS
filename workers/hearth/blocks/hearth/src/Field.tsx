import { useEffect, useState } from "react"
import type { IconName } from "./icons"
import { Icon } from "./icons"
import type { WriteResult } from "./rows"

/**
 * One fact about a deal or a person, changed where it is read. It looks like
 * words until it is pressed, saves when you leave it or press Enter, and says
 * so under itself if Notion wouldn't take the change, with your words kept.
 */
export function Field({
  icon,
  label,
  value,
  placeholder,
  kind = "text",
  long = false,
  onSave,
}: {
  icon: IconName
  label: string
  value: string
  placeholder: string
  kind?: "text" | "email" | "tel" | "url" | "number" | "date"
  /** Several lines, for notes. */
  long?: boolean
  onSave: (next: string) => Promise<WriteResult>
}) {
  const [draft, setDraft] = useState(value)
  const [state, setState] = useState<"still" | "saving" | "saved" | "failed">("still")
  // "Saved" is said for a moment and then goes: enough to trust the field, not enough to read twice.
  useEffect(() => {
    if (state !== "saved") return
    const timer = setTimeout(() => setState("still"), 1800)
    return () => clearTimeout(timer)
  }, [state])
  // What Notion holds changes under the field when it is edited elsewhere; a field being typed in is left alone.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!held && state !== "failed") setDraft(value)
  }, [value, held, state])

  const save = async () => {
    setHeld(false)
    const next = draft.trim()
    if (next === value.trim() || state === "saving") return
    setState("saving")
    const saved = await onSave(next).catch(() => ({ status: "error" as const, error: { message: "" } }))
    setState(saved.status === "error" ? "failed" : "saved")
  }

  const shared = {
    className: "field-input",
    value: draft,
    placeholder,
    "aria-label": label,
    onFocus: () => setHeld(true),
    onBlur: () => void save(),
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setDraft(event.target.value)
      if (state === "failed") setState("still")
    },
  }
  return (
    <label className={long ? "field is-long" : "field"}>
      <span className="field-label">
        <Icon name={icon} size={14} />
        {label}
        {state === "saved" && (
          <span className="field-saved" role="status">
            Saved
          </span>
        )}
      </span>
      {long ? (
        <textarea {...shared} rows={3} />
      ) : (
        <input
          {...shared}
          type={kind}
          inputMode={kind === "number" ? "decimal" : undefined}
          onKeyDown={(event) => {
            // Not a form: Notion's sandbox blocks form submission, so Enter is caught here.
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return
            event.preventDefault()
            event.currentTarget.blur()
          }}
        />
      )}
      {state === "failed" && (
        <span className="field-wrong" role="alert">
          Not saved. Press Enter to try again.
        </span>
      )}
    </label>
  )
}

/** One fact chosen from a short list: a stage, a lifecycle. */
export function Choice({ icon, label, value, options, onSave }: { icon: IconName; label: string; value: string; options: readonly { name: string; label: string }[]; onSave: (next: string) => void }) {
  const known = options.some((option) => option.name === value)
  return (
    <label className="field">
      <span className="field-label">
        <Icon name={icon} size={14} />
        {label}
      </span>
      <select className="narrow field-choice" value={value} aria-label={label} onChange={(event) => onSave(event.target.value)}>
        {!known && <option value={value}>{value || "Not set"}</option>}
        {options.map((option) => (
          <option key={option.name} value={option.name}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
