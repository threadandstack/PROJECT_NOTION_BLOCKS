/**
 * The properties of a task that can be changed from the reader, and what each
 * change saves as. A block can write a page's properties but not its body, so
 * these are the whole of what the reader can edit. Progress isn't here: it has
 * its own pill. Kept free of React and the SDK so it can be tested.
 */

import type { Task } from "./day"
import { dateNote, fullDate, SCHEDULE_DONE } from "./day.ts"

/** One option of a select or status property, as the database has it. */
export type Choice = { id: string; name: string }

export type DateField = {
  key: "deadline" | "start"
  kind: "date"
  label: string
  /** YYYY-MM-DD, or empty when the task has no such date. */
  value: string
  /** "due today", "3 days overdue": only a deadline has one. */
  note?: string
  urgent?: boolean
}

export type ChoiceField = {
  key: "schedule" | "area"
  kind: "choice"
  label: string
  /** The chosen option's name, or empty. */
  value: string
  options: Choice[]
  /** Whether the property can be emptied again. A status always has a value. */
  clearable: boolean
}

export type Field = DateField | ChoiceField

/** What the reader hands back: a day, an option's id, or null to empty the property. */
export type FieldValue = string | null

/**
 * A task's editable properties, in the order the reader shows them. Every one
 * is listed even when empty, so a date or an area can be added from here.
 * Completed is left out of the schedule: a task is finished through its
 * progress, and the database's own automation moves the schedule after it.
 */
export function taskFields(task: Task, today: string, options: { schedule: readonly Choice[]; area: readonly Choice[] }): Field[] {
  const note = task.deadline ? dateNote({ ...task, start: undefined }, today) : undefined
  return [
    { key: "deadline", kind: "date", label: "Deadline", value: task.deadline ?? "", note: note?.text, urgent: note?.urgent },
    { key: "start", kind: "date", label: "Start", value: task.start ?? "" },
    {
      key: "schedule",
      kind: "choice",
      label: "Schedule",
      value: task.schedule,
      options: options.schedule.filter((option) => option.name !== SCHEDULE_DONE),
      clearable: false,
    },
    { key: "area", kind: "choice", label: "Area", value: task.area ?? "", options: [...options.area], clearable: true },
  ]
}

/** A date field's value as the reader words it: "Tuesday 8 December". */
export function dateText(day: string, today: string): string {
  return day ? fullDate(day, Number(today.slice(0, 4))) : ""
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * What a change saves as, keyed by the declared property. Nothing comes back
 * for a change that makes no sense: a date that isn't a day, or a status with
 * no option, since a status can't be empty.
 */
export function fieldWrite(field: Field, value: FieldValue): Record<string, unknown> | undefined {
  if (field.kind === "date") {
    if (value !== null && !DAY.test(value)) return undefined
    return { [field.key]: { type: "date", date: value ? { start: value } : null } }
  }
  const known = value !== null && field.options.some((option) => option.id === value)
  if (value !== null && !known) return undefined
  if (field.key === "schedule") return value ? { schedule: { type: "status", status: { id: value } } } : undefined
  if (!value && !field.clearable) return undefined
  return { [field.key]: { type: "select", select: value ? { id: value } : null } }
}
