import { useEffect, useRef, useState } from "react"
import { isEmoji, normaliseIcon } from "./card"
import { normaliseHex, NOTION_PRESETS } from "./cardColour"
import { HexPicker } from "./HexPicker"

/** The icons people reach for most on cards and callouts, in Notion's picker order. */
const EMOJI = [
  "💡", "📌", "⚠️", "✅", "❗", "❓", "ℹ️", "🔥",
  "📣", "🧭", "✨", "📝", "🚀", "⭐", "💬", "💭",
  "📎", "🔗", "📅", "⏰", "🎯", "🏁", "🛠️", "🔒",
  "🔑", "👀", "👉", "🙌", "👍", "🎉", "⚡", "🌱",
  "🌍", "🎨", "📚", "🧪", "🧠", "❤️", "💙", "💚",
]

type SettingsMenuProps = {
  icon: string
  colour: string
  onIcon: (icon: string) => void
  onColour: (colour: string) => void
  /** While dragging in the picker: show this colour on the card without saving it, or stop showing it. */
  onPreview: (colour: string | null) => void
  onClose: () => void
  menuRef: (node: HTMLDivElement | null) => void
}

/**
 * What clicking the card's icon opens while editing: the card's colour (picked
 * by eye, typed as a hex, or one of Notion's ten colours) and its icon. A preset or an emoji applies at
 * once; a typed hex applies on Enter or when the field is left, and only if it
 * is a real colour.
 */
export function SettingsMenu({ icon, colour, onIcon, onColour, onPreview, onClose, menuRef }: SettingsMenuProps) {
  const [hex, setHex] = useState(colour)
  const [typed, setTyped] = useState("")
  const [hexError, setHexError] = useState<string | null>(null)
  const card = useRef<HTMLDivElement | null>(null)

  useEffect(() => setHex(colour), [colour])
  useEffect(() => {
    card.current?.querySelector<HTMLInputElement>(".hex-input")?.focus()
  }, [])

  function commitHex() {
    const next = normaliseHex(hex)
    if (!next) {
      setHexError(hex.trim() ? "Use six hex digits, like #337EA9, or three, like #37A." : null)
      return
    }
    setHexError(null)
    setHex(next)
    if (next !== colour) onColour(next)
  }

  return (
    <div
      ref={(node) => {
        card.current = node
        menuRef(node)
      }}
      className="format-menu settings-menu"
      role="dialog"
      aria-label="Card colour and icon"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault()
          onClose()
        }
      }}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !card.current?.contains(event.relatedTarget)) {
          commitHex()
          onClose()
        }
      }}
    >
      <div className="menu-header">
        <span className="menu-tab">Colour</span>
      </div>
      <HexPicker
        value={colour}
        onPreview={(next) => {
          setHex(next)
          setHexError(null)
          onPreview(next)
        }}
        onPick={(next) => {
          setHex(next)
          onPreview(null)
          if (next !== colour) onColour(next)
        }}
      />
      <label className="hex-field">
        <span className="hex-preview" style={{ background: normaliseHex(hex) ?? colour }} aria-hidden="true" />
        <input
          className="menu-input hex-input"
          value={hex}
          spellCheck={false}
          aria-label="Colour as a hex code"
          aria-invalid={hexError ? true : undefined}
          onChange={(event) => {
            setHex(event.target.value)
            setHexError(null)
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              commitHex()
            }
          }}
        />
      </label>
      {hexError ? (
        <p className="hex-error" role="alert">
          {hexError}
        </p>
      ) : null}
      <div className="preset-grid" role="group" aria-label="Notion colours">
        {NOTION_PRESETS.map((preset) => (
          <button
            key={preset.hex}
            type="button"
            className={`preset ${preset.hex === colour ? "is-selected" : ""}`}
            style={{ background: preset.hex }}
            title={preset.name}
            aria-label={preset.name}
            aria-pressed={preset.hex === colour}
            onClick={() => {
              setHex(preset.hex)
              setHexError(null)
              onColour(preset.hex)
            }}
          />
        ))}
      </div>

      <div className="menu-header menu-header-spaced">
        <span className="menu-tab">Icon</span>
        {icon ? (
          <button type="button" className="menu-row-button" onClick={() => onIcon("")}>
            Remove
          </button>
        ) : null}
      </div>
      <input
        className="menu-input"
        value={typed}
        placeholder="Type or paste an emoji…"
        aria-label="Emoji"
        onChange={(event) => {
          const value = event.target.value
          if (isEmoji(value)) {
            onIcon(normaliseIcon(value))
            setTyped("")
          } else {
            setTyped(value)
          }
        }}
      />
      <div className="emoji-grid">
        {EMOJI.map((choice) => (
          <button
            key={choice}
            type="button"
            className={`emoji-choice ${choice === icon ? "is-selected" : ""}`}
            aria-label={`Use ${choice}`}
            aria-pressed={choice === icon}
            onClick={() => onIcon(choice)}
          >
            {choice}
          </button>
        ))}
      </div>
    </div>
  )
}
