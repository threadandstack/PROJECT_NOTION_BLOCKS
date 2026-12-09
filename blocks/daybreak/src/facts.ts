/**
 * What the reader says about a thing: the few details worth a glance before
 * deciding whether to open the page itself. A block can read a page's
 * properties but not its written body, so the reader is a summary, with the
 * page one click away. Kept free of React and the SDK so it can be tested.
 */

import type { CalEvent } from "./calendar"
import { eventNote, eventWhen } from "./calendar.ts"
import type { Task } from "./day"
import { dateNote, fullDate } from "./day.ts"

export type Fact = { label: string; value: string; urgent?: boolean }

/** A task's details. Progress isn't here: the reader shows it as steps that can be clicked. */
export function taskFacts(task: Task, today: string): Fact[] {
  const year = Number(today.slice(0, 4))
  const facts: Fact[] = []
  if (task.deadline) {
    const note = dateNote({ ...task, start: undefined }, today)
    facts.push({ label: "Deadline", value: [fullDate(task.deadline, year), note?.text].filter(Boolean).join(", "), urgent: note?.urgent })
  }
  if (task.start) facts.push({ label: "Start", value: fullDate(task.start, year) })
  if (task.schedule) facts.push({ label: "Schedule", value: task.schedule })
  if (task.area) facts.push({ label: "Area", value: task.area })
  return facts
}

export function eventFacts(event: CalEvent, now: Date): Fact[] {
  const note = eventNote(event, now)
  const facts: Fact[] = [{ label: "When", value: eventWhen(event, now) + (note ? ` (${note})` : ""), urgent: note.startsWith("now") }]
  if (event.location) facts.push({ label: "Where", value: event.location })
  return facts
}
