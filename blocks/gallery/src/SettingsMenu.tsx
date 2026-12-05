import { useEffect } from "react"
import { LAYOUTS, type Settings } from "./gallery"

type Props = {
  settings: Settings
  tags: string[]
  onChange: (change: Partial<Settings>) => void
  onClose: () => void
  menuRef: (node: HTMLDivElement | null) => void
}

/**
 * The gallery's settings: its layout, and which photos it shows, either all
 * of them or only those with the chosen tags (from the database's Tags).
 */
export function SettingsMenu({ settings, tags, onChange, onClose, menuRef }: Props) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose()
    window.addEventListener("keydown", close)
    return () => window.removeEventListener("keydown", close)
  }, [onClose])

  const chosen = new Set(settings.tags.map((tag) => tag.toLowerCase()))
  const toggleTag = (tag: string) => {
    const next = chosen.has(tag.toLowerCase())
      ? settings.tags.filter((item) => item.toLowerCase() !== tag.toLowerCase())
      : [...settings.tags, tag]
    onChange({ tags: next })
  }

  return (
    <>
      <div className="menu-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={menuRef} className="menu settings-menu" role="dialog" aria-label="Gallery settings">
        <p className="menu-heading">Layout</p>
        <div className="segmented" role="group" aria-label="Layout">
          {LAYOUTS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={settings.layout === option.value ? "is-active" : ""}
              aria-pressed={settings.layout === option.value}
              onClick={() => option.value !== settings.layout && onChange({ layout: option.value })}
            >
              {option.label}
            </button>
          ))}
        </div>

        <p className="menu-heading">Show</p>
        <div className="chips" role="group" aria-label="Photos to show">
          <button
            type="button"
            className={`chip ${settings.tags.length === 0 ? "is-on" : ""}`}
            aria-pressed={settings.tags.length === 0}
            onClick={() => settings.tags.length && onChange({ tags: [] })}
          >
            All photos
          </button>
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`chip ${chosen.has(tag.toLowerCase()) ? "is-on" : ""}`}
              aria-pressed={chosen.has(tag.toLowerCase())}
              onClick={() => toggleTag(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
        {tags.length === 0 ? (
          <p className="menu-note">Tag photos in the database to show only some of them here.</p>
        ) : (
          <p className="menu-note">Choose tags to show only photos with any of them.</p>
        )}
      </div>
    </>
  )
}
