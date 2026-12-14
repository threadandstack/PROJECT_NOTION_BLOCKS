import type { NotionPropertySchema } from "@notionhq/custom-blocks"
import type { DataSourceQueryItem, DataSourceQueryOptions } from "@notionhq/custom-blocks/data-sources"
import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openExternalUrl, openPage } from "@notionhq/custom-blocks/navigation"
import type { NotionPage, NotionPageData, NotionPagePropertyValue, NotionPagePropertyWrites, PageTarget } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"

/**
 * Rows in the shape the page's own logic reads: plain values by declared
 * property key, plus the few things it does to a row. Every SDK call the page
 * makes about tasks goes through here, as rows.ts does in the other blocks,
 * so a change in the SDK's shapes lands in one file.
 */

export type RowValue = string | boolean | null | undefined

export type WriteResult = { status: "success" } | { status: "error"; error: { message: string } }

export type Row = {
  id: string
  propertiesByKey: Record<string, RowValue>
  update(args: { properties: NotionPagePropertyWrites }): Promise<WriteResult>
  /** Open the task over the page, as Notion does from a database. */
  open(): Promise<WriteResult>
  /** Take the row out of its database: Notion's archive, which `restore` undoes. */
  remove(): Promise<WriteResult>
  restore(): Promise<WriteResult>
}

function joinText(items: readonly Record<string, unknown>[] | null): string {
  if (!items) return ""
  return items.map((item) => (typeof item.plainText === "string" ? item.plainText : "")).join("")
}

/** One typed property value as a plain one. Dates read as their start day, YYYY-MM-DD. */
export function plainValue(value: NotionPagePropertyValue | null | undefined): RowValue {
  if (!value || ("restricted" in value && value.restricted)) return undefined
  switch (value.type) {
    case "title":
      return joinText(value.title)
    case "rich_text":
      return joinText(value.richText)
    case "checkbox":
      return value.checkbox
    case "select":
      return value.select?.name ?? undefined
    case "status":
      return value.status?.name ?? undefined
    case "date":
      return value.date?.start ? value.date.start.slice(0, 10) : undefined
    case "url":
      return value.url ?? undefined
    case "created_time":
      return value.createdTime ? value.createdTime.slice(0, 10) : undefined
    default:
      return undefined
  }
}

function plainValues(data: NotionPageData): Record<string, RowValue> {
  const propertiesByKey: Record<string, RowValue> = {}
  for (const [key, value] of Object.entries(data.getPropertiesByKey())) {
    // "chosen" is an instant, not a day: which photograph was picked last depends on the time.
    const instant = key === "chosen" && value && value.type === "date" && !("restricted" in value && value.restricted) ? value.date?.start : undefined
    propertiesByKey[key] = instant ?? plainValue(value)
  }
  return propertiesByKey
}

/** A bridge call Notion rejects is never answered, so every one races a timeout. */
function withTimeout(call: Promise<WriteResult>, what: string, wait = 12000): Promise<WriteResult> {
  const late = new Promise<WriteResult>((resolve) =>
    setTimeout(() => resolve({ status: "error", error: { message: `Notion didn't answer when ${what}.` } }), wait)
  )
  return Promise.race([call, late])
}

function toRow(page: NotionPage<Extract<PageTarget, { pageId: string }>>, propertiesByKey: Record<string, RowValue>): Row {
  return {
    id: page.target.pageId,
    propertiesByKey,
    update: (args) => withTimeout(page.updateByKey(args), "saving the task"),
    open: () => withTimeout(openPage(page, { mode: "center_peek" }), "opening the task"),
    remove: async () => {
      const result = await withTimeout(page.archive(), "deleting")
      if (result.status === "success") mark(page.target.pageId, "gone")
      return result
    },
    restore: async () => {
      const result = await withTimeout(page.unarchive(), "putting it back")
      if (result.status === "success") mark(page.target.pageId, "back")
      return result
    },
  }
}

/**
 * Open a web address. Notion asks the reader to confirm first, so this waits
 * longer than other calls; saying no to that is not an error worth showing.
 */
export async function openLink(url: string): Promise<WriteResult> {
  const result = await withTimeout(openExternalUrl(url), "opening the link", 45000)
  if (result.status === "error" && "code" in result.error && result.error.code === "user_decline") return { status: "success" }
  return result
}

/**
 * What this page itself has deleted or put back. Notion goes on listing an
 * archived row to the page, and can be slow to say a row has changed, so the
 * page keeps its own note and every list drops what it has deleted at once.
 */
const marks = new Map<string, "gone" | "back">()
const watchers = new Set<() => void>()
let marked = 0
function mark(id: string, as: "gone" | "back") {
  marks.set(id, as)
  marked += 1
  for (const watcher of watchers) watcher()
}
const watchMarks = (watcher: () => void) => {
  watchers.add(watcher)
  return () => void watchers.delete(watcher)
}

/** A row that has been deleted, here or in Notion, is not shown. */
export const isGone = (id: string, archived: boolean): boolean => marks.get(id) === "gone" || (archived && marks.get(id) !== "back")

export function toRows(all: readonly DataSourceQueryItem[]): Row[] {
  const items = all.filter(({ page, data }) => !isGone(page.target.pageId, data.isArchived || data.inTrash))
  return items.map(({ page, data }) => toRow(page, plainValues(data)))
}

export type RowsQuery = {
  rows: Row[]
  isLoading: boolean
  hasMore: boolean
  error?: { message: string }
}

/** Subscribe to a declared data source's rows; the list follows edits made anywhere in Notion. */
export function useRows(
  dataSourceKey: string,
  options: { filter?: DataSourceQueryOptions["filter"]; sorts?: DataSourceQueryOptions["sorts"]; limit: number }
): RowsQuery {
  const query = NotionDataSource.fromKey(dataSourceKey).createQuery({
    ...(options.filter ? { filter: options.filter } : {}),
    ...(options.sorts ? { sorts: options.sorts } : {}),
  })
  const snapshot = useQuerySubscription(query, { limit: options.limit })
  const deleted = useSyncExternalStore(watchMarks, () => marked)
  const rows = useMemo(() => toRows(snapshot.items), [snapshot.items, deleted])
  return {
    rows,
    isLoading: snapshot.status === "loading",
    hasMore: snapshot.hasMore,
    error: snapshot.status === "error" ? snapshot.error : undefined,
  }
}

export type SourceProperty = NotionPropertySchema & { id: string }

/** The bound source's property schemas by declared key: status options live here, not on rows. */
export function useSchemasByKey(dataSourceKey: string): Record<string, SourceProperty | undefined> {
  const [schemas, setSchemas] = useState<Record<string, SourceProperty | undefined>>({})
  useEffect(() => {
    return NotionDataSource.fromKey(dataSourceKey).subscribe((state) => {
      if (state.status !== "success" || state.type !== "available") return
      setSchemas({ ...state.getPropertiesByKey() } as Record<string, SourceProperty | undefined>)
    })
  }, [dataSourceKey])
  return schemas
}
