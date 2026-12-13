import { memo, useLayoutEffect, useRef, useState } from "react"
import { lineAt, lineParts } from "./marks"

/**
 * Where the piece is written. It is a plain text field, so typing, undo,
 * spelling and selection all behave as the browser's own; the words are drawn
 * a second time behind it, with every mark (a heading's #, a link's address,
 * one of Notion's tags) set back so the words stand forward. The field's own
 * text is clear, and only its caret shows.
 *
 * With `focus` on, every line but the one being written is set back too.
 */

const Line = memo(function Line({ text, away }: { text: string; away: boolean }) {
  return (
    <div className={away ? "editor-line is-away" : "editor-line"}>
      {text === ""
        ? "​"
        : lineParts(text).map((part, index) =>
            part.quiet ? (
              <span key={index} className="editor-mark">
                {part.text}
              </span>
            ) : (
              part.text
            ),
          )}
    </div>
  )
})

export function Editor({
  value,
  onChange,
  placeholder,
  label,
  focus,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  label: string
  /** Set every line back but the one the caret is on. */
  focus: boolean
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [line, setLine] = useState(-1)

  // As tall as what is written, so the page scrolls and the field never does.
  useLayoutEffect(() => {
    const element = field.current
    if (!element) return
    element.style.height = "auto"
    element.style.height = `${element.scrollHeight}px`
  }, [value])

  // While a stretch of text is selected nothing is set back: selecting across dimmed lines is disorienting.
  const follow = () => {
    const element = field.current
    if (!element) return
    setLine(element.selectionStart === element.selectionEnd ? lineAt(element.value, element.selectionStart) : -1)
  }

  const lines = value.split("\n")
  return (
    <div className={focus && line >= 0 ? "editor is-focused" : "editor"}>
      <div className="editor-drawn" aria-hidden="true">
        {lines.map((text, index) => (
          <Line key={index} text={text} away={focus && line >= 0 && index !== line} />
        ))}
      </div>
      <textarea
        ref={field}
        className="editor-field"
        value={value}
        rows={1}
        placeholder={placeholder}
        aria-label={label}
        spellCheck
        onChange={(event) => {
          onChange(event.target.value)
          setLine(lineAt(event.target.value, event.target.selectionStart))
        }}
        onSelect={follow}
        onFocus={follow}
        onBlur={() => setLine(-1)}
      />
    </div>
  )
}
