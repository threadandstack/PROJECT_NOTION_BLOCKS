import { useEffect, useRef } from "react"
import type { Step } from "./day"
import { CloseIcon, StatusIcon } from "./icons"
import type { Fact } from "./facts"
import type { WriteResult } from "./rows"

export type ReaderAction = { label: string; primary?: boolean; run: () => Promise<WriteResult> }

/** Something opened from the page: a task, an event, or a row from one of the menus. */
export type ReaderItem = {
  id: string
  /** "Task", "Meeting", "Event": the small word above the title. */
  kind: string
  title: string
  facts: Fact[]
  /** Set for tasks: the reader shows their progress as steps. */
  isTask?: boolean
  actions: ReaderAction[]
}

/**
 * Daybreak's own way of opening something: a quiet card over the photograph,
 * in the page's type and colours, with the page itself one click away. It
 * closes on Escape, on its close button, or on a click outside it.
 */
export function Reader({
  item,
  step,
  steps,
  onStep,
  onClose,
  onNotice,
}: {
  item: ReaderItem
  /** A task's current step, when the item is a task. */
  step?: Step
  steps: readonly Step[]
  onStep: (step: Step) => void
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const card = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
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
        <p className="label">{item.kind}</p>
        <h2 className="reader-title">{item.title}</h2>

        {item.isTask && step && steps.length > 0 && (
          <div className="reader-steps" role="group" aria-label="Progress">
            {steps.map((name) => (
              <button
                key={name}
                type="button"
                className={name === step ? "reader-step is-current" : "reader-step"}
                aria-pressed={name === step}
                onClick={() => name !== step && onStep(name)}
              >
                <StatusIcon step={name} />
                {name}
              </button>
            ))}
          </div>
        )}

        {item.facts.length > 0 && (
          <dl className="reader-facts">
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
