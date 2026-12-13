import { useEffect, useRef, useState, type ReactNode } from "react"
import { isoDay, nextStep, type Step } from "./day"
import { CloseIcon, KindIcon, kindOf, StatusIcon } from "./icons"
import type { Fact } from "./facts"
import { dateText, type ChoiceField, type DateField, type Field, type FieldValue } from "./fields"
import type { WriteResult } from "./rows"

export type ReaderAction = { label: string; primary?: boolean; run: () => Promise<WriteResult> }

/** Something opened from the page: a task, an event, or a row from one of the menus. */
export type ReaderItem = {
  id: string
  /** "Task", "Meeting", "Event": the small word above the title. */
  kind: string
  title: string
  facts: Fact[]
  /** Set for tasks: the reader shows their progress as a pill. */
  isTask?: boolean
  actions: ReaderAction[]
}

export type SaveField = (field: Field, value: FieldValue) => Promise<WriteResult>

/**
 * Daybreak's own way of opening something: a pane of glass over the
 * photograph, in the page's type and colours, with the page itself one click
 * away. A task's properties can be changed here. It closes on Escape, on its
 * close button, or on a click outside it.
 */
export function Reader({
  item,
  step,
  steps,
  fields,
  onStep,
  onField,
  onRename,
  onClose,
  onNotice,
}: {
  item: ReaderItem
  /** A task's current step, when the item is a task. */
  step?: Step
  steps: readonly Step[]
  /** A task's properties as they are now, each one editable. */
  fields: readonly Field[]
  onStep: (step: Step) => void
  onField: SaveField
  /** Save a new name. Given only for what the page may rename (a task). */
  onRename?: (title: string) => Promise<{ status: "success" } | { status: "error"; error: { message: string } }>
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const card = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      // Escape while renaming puts the old name back; it doesn't close the reader.
      if (event.target instanceof HTMLElement && event.target.isContentEditable) return
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", escape)
    card.current?.focus()
    return () => document.removeEventListener("keydown", escape)
  }, [onClose])

  const run = async (action: ReaderAction) => {
    const result = await action.run()
    if (result.status === "error") onNotice(`Couldn't do that. ${result.error.message}`)
  }

  return (
    <div className="reader-veil" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="reader" role="dialog" aria-modal="true" aria-label={item.title} tabIndex={-1} ref={card}>
        <button type="button" className="reader-close" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
        <p className="heading">
          <KindIcon name={kindOf(item.kind)} />
          {item.kind}
        </p>
        {onRename ? (
          // The name is edited where it is read: press it, type, Enter or click away to save, Escape to put it back.
          <h2
            className="reader-title is-editable"
            contentEditable="plaintext-only"
            suppressContentEditableWarning
            spellCheck={false}
            role="textbox"
            aria-label="Name"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                event.currentTarget.blur()
              } else if (event.key === "Escape") {
                event.currentTarget.textContent = item.title
                event.currentTarget.blur()
              }
            }}
            onBlur={(event) => {
              const node = event.currentTarget
              const wanted = (node.textContent ?? "").replace(/\s+/g, " ").trim()
              if (!wanted || wanted === item.title) {
                node.textContent = item.title
                return
              }
              void onRename(wanted).then((result) => {
                if (result.status === "error") node.textContent = item.title
              })
            }}
          >
            {item.title}
          </h2>
        ) : (
          <h2 className="reader-title">{item.title}</h2>
        )}

        {item.isTask && step && steps.length > 0 && <StepPill step={step} steps={steps} onStep={onStep} />}

        {(fields.length > 0 || item.facts.length > 0) && (
          <dl className="reader-facts">
            {fields.map((field) => (
              <div key={field.key} className="reader-fact is-field">
                <dt>{field.label}</dt>
                <dd>{field.kind === "date" ? <DateControl field={field} onField={onField} /> : <ChoiceControl field={field} onField={onField} />}</dd>
              </div>
            ))}
            {item.facts.map((fact) => (
              <div key={fact.label} className="reader-fact">
                <dt>{fact.label}</dt>
                <dd className={fact.urgent ? "is-urgent" : undefined}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {item.actions.length > 0 && (
          <div className="reader-actions">
            {item.actions.map((action) => (
              <button
                key={action.label}
                type="button"
                className={action.primary ? "reader-action is-primary" : "reader-action"}
                onClick={() => void run(action)}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** How long a pill takes to change faces: a little longer than `slide-in` in the stylesheet. */
const SLIDE = 440

/**
 * The words inside a pill. When the word changes, the old one slides out to
 * the right as the new one comes in from the left, the two moving together.
 * Unseen copies of every word it could show hold the pill at the width of its
 * longest, so it never jumps. The parent carries the `slide` class.
 */
function Slide({ current, all, render = (name) => name }: { current: string; all: readonly string[]; render?: (name: string) => ReactNode }) {
  const [faces, setFaces] = useState<{ now: string; was: string | null }>({ now: current, was: null })
  if (faces.now !== current) setFaces({ now: current, was: faces.now })
  useEffect(() => {
    if (faces.was === null) return
    const done = setTimeout(() => setFaces((held) => ({ ...held, was: null })), SLIDE)
    return () => clearTimeout(done)
  }, [faces])

  return (
    <>
      {[...new Set([...all, current])].map((name) => (
        <span key={`ghost-${name}`} className="slide-face is-ghost" aria-hidden="true">
          {render(name)}
        </span>
      ))}
      {faces.was !== null && (
        <span key={`out-${faces.was}`} className="slide-face is-out" aria-hidden="true">
          {render(faces.was)}
        </span>
      )}
      <span key={`in-${faces.now}`} className={faces.was !== null ? "slide-face is-in" : "slide-face"}>
        {render(faces.now)}
      </span>
    </>
  )
}

/**
 * A task's progress as one pill. A click moves it on to the next step, round
 * to the start after the last. The page saves once, after the last click.
 */
function StepPill({ step, steps, onStep }: { step: Step; steps: readonly Step[]; onStep: (step: Step) => void }) {
  const canStep = steps.length > 1
  const next = nextStep(step, steps)
  return (
    <button
      type="button"
      className="chip slide reader-step"
      onClick={() => canStep && onStep(next)}
      disabled={!canStep}
      aria-label={canStep ? `Progress: ${step}. Move to ${next}` : `Progress: ${step}`}
      title={canStep ? `Move to ${next.toLowerCase()}` : undefined}
    >
      <Slide
        current={step}
        all={steps}
        render={(name) => (
          <>
            <StatusIcon step={name as Step} />
            {name}
          </>
        )}
      />
    </button>
  )
}

/** What a control shows: the saved value, or the change just made while it saves. */
function useShown(saved: string, save: (value: FieldValue) => Promise<WriteResult>) {
  const [shown, setShown] = useState(saved)
  useEffect(() => setShown(saved), [saved])
  const change = async (value: string, write: FieldValue) => {
    setShown(value)
    const result = await save(write)
    // A change that didn't save goes back to what the task really has.
    if (result.status === "error") setShown(saved)
  }
  return [shown, change] as const
}

/** How long a date waits before it is saved, so stepping through days with the keyboard saves once. */
const DATE_WAIT = 600

/**
 * A date as a pill. The browser's own date field lies unseen over it, so a
 * click or tap opens the picker the device already has. The cross empties it.
 */
function DateControl({ field, onField }: { field: DateField; onField: SaveField }) {
  const [shown, change] = useShown(field.value, (value) => onField(field, value))
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [typed, setTyped] = useState<string | null>(null)
  useEffect(() => () => clearTimeout(wait.current), [])

  const pick = (day: string) => {
    // A half-typed date reads as empty; only the cross clears.
    if (!day) return
    setTyped(day)
    clearTimeout(wait.current)
    wait.current = setTimeout(() => {
      setTyped(null)
      void change(day, day)
    }, DATE_WAIT)
  }
  const clear = () => {
    clearTimeout(wait.current)
    setTyped(null)
    void change("", null)
  }

  const day = typed ?? shown
  const today = isoDay(new Date())
  const settled = typed === null && shown === field.value
  return (
    <span className="field">
      <span className={day ? "chip field-date" : "chip field-date is-empty"}>
        {day ? dateText(day, today) : "Add a date"}
        <input type="date" className="field-date-input" value={day} aria-label={field.label} onChange={(event) => pick(event.target.value)} />
      </span>
      {day && settled && field.note && <span className={field.urgent ? "field-note is-urgent" : "field-note"}>{field.note}</span>}
      {day && (
        <button type="button" className="field-clear" onClick={clear} aria-label={`Clear the ${field.label.toLowerCase()}`} title="Clear">
          <CloseIcon />
        </button>
      )}
    </span>
  )
}

const NONE = "None"

/**
 * A select or status as a pill. A click lays its other options out beside it;
 * choosing one slides it into the pill and puts the rest away.
 */
function ChoiceControl({ field, onField }: { field: ChoiceField; onField: SaveField }) {
  const [shown, change] = useShown(field.value, (value) => onField(field, value))
  const [open, setOpen] = useState(false)

  // Without the database's options there is nothing to choose between: the value is just shown.
  if (field.options.length === 0) return <>{shown || NONE}</>

  const names = [...field.options.map((option) => option.name), NONE]
  const others = field.options.filter((option) => option.name !== shown)
  const choose = (name: string, id: FieldValue) => {
    setOpen(false)
    void change(name, id)
  }
  return (
    <span className="field is-choice">
      <button
        type="button"
        className={shown ? "chip slide" : "chip slide is-empty"}
        aria-expanded={open}
        aria-label={`${field.label}: ${shown || NONE}. Change`}
        onClick={() => setOpen((was) => !was)}
      >
        <Slide current={shown || NONE} all={names} />
      </button>
      {open && (
        <span className="field-options" role="group" aria-label={`${field.label} options`}>
          {others.map((option) => (
            <button key={option.id} type="button" className="chip is-option" onClick={() => choose(option.name, option.id)}>
              {option.name}
            </button>
          ))}
          {field.clearable && shown && (
            <button type="button" className="chip is-option is-empty" onClick={() => choose("", null)}>
              {NONE}
            </button>
          )}
        </span>
      )}
    </span>
  )
}
