import type { RowValue } from "./rows"

/**
 * The menus along the top of the page: one per database Brendan works from.
 * Each opens a short list from that database, newest or most pressing first,
 * as a shortcut to the page itself. This file is only the description of each
 * menu, kept free of the SDK so it can be tested.
 */

type Values = Record<string, RowValue>

export type MenuSort = { key: string; direction: "ascending" | "descending" }

export type Menu = {
  /** The declared data source key in src/index.ts. */
  source: string
  label: string
  filter?: Record<string, unknown>
  sorts: MenuSort[]
  /** Rows the query can't exclude by itself. */
  keep?: (values: Values) => boolean
  /** The small grey note beside each title. */
  note: (values: Values) => string
  /** Rows carry a web address in `url`, and clicking one goes there. */
  external?: boolean
  empty: string
}

/** How many rows a menu shows. A menu is a shortcut, not the database. */
export const MENU_LIMIT = 12

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "2026-12-08" as "8 Dec"; the year is added only when it isn't this one. */
export function shortDate(iso: RowValue, thisYear: number): string {
  if (typeof iso !== "string") return ""
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!match) return ""
  const [, year, month, day] = match
  const text = `${Number(day)} ${MONTHS[Number(month) - 1] ?? ""}`.trim()
  return Number(year) === thisYear ? text : `${text} ${year}`
}

const text = (value: RowValue): string => (typeof value === "string" ? value : "")

export function menus(thisYear: number): Menu[] {
  const date = (key: string) => (values: Values) => shortDate(values[key], thisYear)
  return [
    {
      source: "tasks",
      label: "Tasks",
      filter: { key: "schedule", status: { equals: "This week" } },
      sorts: [{ key: "deadline", direction: "ascending" }],
      keep: (values) => !["Done", "Cancelled"].includes(text(values.progress)),
      note: (values) => (values.deadline ? `due ${shortDate(values.deadline, thisYear)}` : text(values.area)),
      empty: "Nothing planned for this week.",
    },
    {
      source: "projects",
      label: "Projects",
      filter: { key: "progress", status: { doesNotEqual: "Done" } },
      sorts: [{ key: "deadline", direction: "ascending" }],
      keep: (values) => text(values.progress) !== "Cancelled",
      note: (values) => (values.deadline ? `due ${shortDate(values.deadline, thisYear)}` : text(values.progress)),
      empty: "No open projects.",
    },
    {
      source: "documents",
      label: "Documents",
      sorts: [{ key: "created", direction: "descending" }],
      note: (values) => text(values.kind),
      empty: "No documents yet.",
    },
    {
      source: "meetings",
      label: "Meetings",
      sorts: [{ key: "date", direction: "descending" }],
      note: date("date"),
      empty: "No meetings yet.",
    },
    {
      source: "sessions",
      label: "Setup sessions",
      sorts: [{ key: "date", direction: "descending" }],
      note: date("date"),
      empty: "No setup sessions yet.",
    },
    {
      source: "links",
      label: "Links",
      sorts: [{ key: "title", direction: "ascending" }],
      note: (values) => text(values.kind),
      external: true,
      empty: "No links yet.",
    },
  ]
}
