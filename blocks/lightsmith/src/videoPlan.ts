/**
 * Videos: planning what to film, in the same manner as the scratchpad. No
 * React and no SDK in here, so it can be tested.
 *
 * The names below are the Status options of the videos database. THE ORIGINAL
 * AUTHOR'S: change them to match yours.
 */

export const VIDEO_IDEA = "Idea Log"
export const VIDEO_DONE = "Completed"

/**
 * The statuses a video's circle steps through, one press each, and how full
 * the circle is drawn at each ("dashed" for an idea, then a part of a ring).
 * Cancelled and On Hold are not steps: they take a video off the plan, so they
 * stay a deliberate choice made in Notion.
 */
export const VIDEO_STEPS: readonly { status: string; label: string; ring: "dashed" | number; color: string }[] = [
  { status: VIDEO_IDEA, label: "Idea", ring: "dashed", color: "gray" },
  { status: "Planned", label: "Planned", ring: 1 / 8, color: "purple" },
  { status: "In Progress - Script/Concept", label: "Script", ring: 3 / 8, color: "red" },
  { status: "In Progress - shoot", label: "Shoot", ring: 5 / 8, color: "orange" },
  { status: "In Progress - Editing", label: "Edit", ring: 7 / 8, color: "yellow" },
  { status: VIDEO_DONE, label: "Done", ring: 1, color: "green" },
]

/** Statuses that take a video off the plan. */
export const VIDEO_AWAY = ["Cancelled", "On Hold"]

export type VideoRow = { id: string; propertiesByKey: Record<string, unknown> }

export type Video<R extends VideoRow = VideoRow> = {
  id: string
  title: string
  status: string
  /** The series it belongs to. */
  epic: string
  description: string
  /** The day it is meant to be filmed. */
  shootDate?: string
  /** The day it is meant to go out. */
  date?: string
  wave: string
  row: R
}

const text = (value: unknown): string => (typeof value === "string" ? value : "")

export function toVideos<R extends VideoRow>(rows: readonly R[]): Video<R>[] {
  return rows.map((row) => {
    const p = row.propertiesByKey
    return {
      id: row.id,
      title: text(p.title).trim() || "Untitled video",
      status: text(p.status),
      epic: text(p.epic),
      description: text(p.description).trim(),
      shootDate: text(p.shootDate) || undefined,
      date: text(p.date) || undefined,
      wave: text(p.wave),
      row,
    }
  })
}

/** Where a status sits in the walk. Anything unfamiliar counts as an idea, so nothing goes missing. */
export function videoStepAt(status: string): number {
  const at = VIDEO_STEPS.findIndex((step) => step.status === status)
  return at < 0 ? 0 : at
}

/**
 * The step a press moves to. Only steps the database really has are used, and
 * a press on the last goes back round to the first, so an overshoot can be undone.
 */
export function nextVideoStep(status: string, available: readonly string[] = VIDEO_STEPS.map((step) => step.status)): (typeof VIDEO_STEPS)[number] {
  const steps = VIDEO_STEPS.filter((step) => available.includes(step.status))
  if (steps.length === 0) return VIDEO_STEPS[videoStepAt(status)]
  const at = steps.findIndex((step) => step.status === status)
  return steps[(at + 1) % steps.length]
}

export type VideoPlan<V extends Video = Video> = {
  /** Only a name so far. */
  ideas: V[]
  /** Planned, being written, filmed or cut: furthest along first, then by shoot date. */
  making: V[]
  /** Finished, newest first. */
  done: V[]
}

const byDay = (one: string | undefined, other: string | undefined) => (one ?? "9999").localeCompare(other ?? "9999")

/** Sort the videos for the page. Cancelled and held videos are left out, as they are off the plan. */
export function planVideos<V extends Video>(videos: readonly V[]): VideoPlan<V> {
  const plan: VideoPlan<V> = { ideas: [], making: [], done: [] }
  for (const video of videos) {
    if (VIDEO_AWAY.includes(video.status)) continue
    const at = videoStepAt(video.status)
    if (at === 0) plan.ideas.push(video)
    else if (video.status === VIDEO_DONE) plan.done.push(video)
    else plan.making.push(video)
  }
  plan.making.sort((one, other) => videoStepAt(other.status) - videoStepAt(one.status) || byDay(one.shootDate, other.shootDate) || one.title.localeCompare(other.title))
  plan.done.sort((one, other) => (other.date ?? other.shootDate ?? "").localeCompare(one.date ?? one.shootDate ?? ""))
  return plan
}

/**
 * What Home says about the videos: the few furthest along, or failing that
 * one line on how many ideas are waiting. Ideas are counted and not listed:
 * Home shows what is in motion, and the full list is a press away.
 */
export function homeVideos<V extends Video>(videos: readonly V[], most = 3): { shown: V[]; making: number; ideas: number; line: string } {
  const plan = planVideos(videos)
  const shown = plan.making.slice(0, most)
  const ideas = plan.ideas.length
  const line =
    shown.length > 0
      ? ""
      : ideas > 0
        ? `${ideas} video ${ideas === 1 ? "idea" : "ideas"} waiting. None is planned yet.`
        : "Videos you are planning show here."
  return { shown, making: plan.making.length, ideas, line }
}

/** A video's line of facts: where it is, and when it is filmed or due. */
export function videoNote(video: Video, day: (iso: string) => string): string {
  const step = VIDEO_STEPS[videoStepAt(video.status)]
  return [step.label, video.shootDate ? `Shoot ${day(video.shootDate)}` : video.date ? day(video.date) : ""].filter(Boolean).join(" · ")
}

/**
 * Videos in a series, gathered under its name, in the order the series first
 * appears. Those with no series come last under an empty name.
 */
export function bySeries<V extends Video>(videos: readonly V[]): { epic: string; videos: V[] }[] {
  const groups = new Map<string, V[]>()
  for (const video of videos) groups.set(video.epic, [...(groups.get(video.epic) ?? []), video])
  return [...groups.entries()].sort(([one], [other]) => Number(one === "") - Number(other === "")).map(([epic, list]) => ({ epic, videos: list }))
}
