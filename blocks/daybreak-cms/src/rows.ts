import type { NotionPropertySchema } from "@notionhq/custom-blocks"
import type { DataSourceQueryItem, DataSourceQueryOptions } from "@notionhq/custom-blocks/data-sources"
import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openExternalUrl, openPage } from "@notionhq/custom-blocks/navigation"
import type { NotionPage, NotionPageData, NotionPagePropertyValue, NotionPagePropertyWrites, PageTarget } from "@notionhq/custom-blocks/pages"
import { createPage } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useState } from "react"

/**
 * Rows in the shape the page's own logic reads: plain values by declared
 * property key, plus the few things it does to a row. Every SDK call the page
 * makes goes through here, so a change in the SDK's shapes lands in one file.
 */

export type RowValue = string | number | boolean | string[] | null | undefined

export type WriteResult = { status: "success" } | { status: "error"; error: { message: string } }

export type Row = {
  id: string
  propertiesByKey: Record<string, RowValue>
  update(args: { properties: NotionPagePropertyWrites }): Promise<WriteResult>
  /** Open the row over the page, as Notion does from a database. */
  open(): Promise<WriteResult>
}

function joinText(items: readonly Record<string, unknown>[] | null): string {
  if (!items) return ""
  return items.map((item) => (typeof item.plainText === "string" ? item.plainText : "")).join("")
}

/** A file entry's address, whichever of the SDK's shapes it arrives in. */
function fileUrl(item: unknown): string {
  if (!item || typeof item !== "object") return ""
  const entry = item as Record<string, unknown>
  for (const key of ["file", "external"]) {
    const inner = entry[key]
    if (inner && typeof inner === "object" && typeof (inner as Record<string, unknown>).url === "string") return (inner as { url: string }).url
  }
  return typeof entry.url === "string" ? entry.url : ""
}

/** One typed property value as a plain one. Dates read as Notion stores them: a day, or an instant. */
export function plainValue(value: NotionPagePropertyValue | null | undefined): RowValue {
  if (!value || ("restricted" in value && value.restricted)) return undefined
  switch (value.type) {
    case "title":
      return joinText(value.title)
    case "rich_text":
      return joinText(value.richText)
    case "number":
      return value.number ?? undefined
    case "checkbox":
      return value.checkbox
    case "select":
      return value.select?.name ?? undefined
    case "status":
      return value.status?.name ?? undefined
    case "multi_select":
      return value.multiSelect.flatMap((option) => (option.name ? [option.name] : []))
    case "date":
      return value.date?.start ?? undefined
    case "url":
      return value.url ?? undefined
    case "files":
      return (value.files as readonly unknown[]).map(fileUrl).filter(Boolean)
    case "created_time":
      return value.createdTime ?? undefined
    default:
      return undefined
  }
}

function plainValues(data: NotionPageData): Record<string, RowValue> {
  const propertiesByKey: Record<string, RowValue> = {}
  for (const [key, value] of Object.entries(data.getPropertiesByKey())) propertiesByKey[key] = plainValue(value)
  return propertiesByKey
}

/** A bridge call Notion rejects is never answered, so every one races a timeout. */
function withTimeout<T extends WriteResult>(call: Promise<T>, what: string, wait = 12000): Promise<T | WriteResult> {
  const late = new Promise<WriteResult>((resolve) =>
    setTimeout(() => resolve({ status: "error", error: { message: `Notion didn't answer when ${what}.` } }), wait)
  )
  return Promise.race([call, late])
}

function toRow(page: NotionPage<Extract<PageTarget, { pageId: string }>>, propertiesByKey: Record<string, RowValue>): Row {
  return {
    id: page.target.pageId,
    propertiesByKey,
    update: (args) => withTimeout(page.updateByKey(args), "saving"),
    open: () => withTimeout(openPage(page, { mode: "center_peek" }), "opening the page"),
  }
}

/** Make a new row in a declared data source. Gives back its id, so the page can open it once it arrives. */
export async function addRow(dataSourceKey: string, properties: NotionPagePropertyWrites): Promise<{ status: "success"; id: string } | Extract<WriteResult, { status: "error" }>> {
  const result = await withTimeout(
    createPage({ parent: NotionDataSource.fromKey(dataSourceKey), properties }).then((created) =>
      created.status === "success"
        ? ({ status: "success", id: created.page.target.pageId } as const)
        : ({ status: "error", error: { message: created.error.message } } as const)
    ),
    "making the post"
  )
  if (result.status === "error") return result
  return result as { status: "success"; id: string }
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

export function toRows(items: readonly DataSourceQueryItem[]): Row[] {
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
  const rows = useMemo(() => toRows(snapshot.items), [snapshot.items])
  return {
    rows,
    isLoading: snapshot.status === "loading",
    hasMore: snapshot.hasMore,
    error: snapshot.status === "error" ? snapshot.error : undefined,
  }
}

export type SourceProperty = NotionPropertySchema & { id: string }

/** The bound source's property schemas by declared key: the options of a select live here, not on rows. */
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
