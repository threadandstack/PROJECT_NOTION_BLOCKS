import type { NotionPropertySchema } from "@notionhq/custom-blocks"
import type { DataSourceQueryItem, DataSourceQueryOptions } from "@notionhq/custom-blocks/data-sources"
import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { NotionPage, NotionPageData, NotionPagePropertyValue, NotionPagePropertyWrites, PageTarget } from "@notionhq/custom-blocks/pages"
import { createPage } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useState } from "react"

/**
 * Rows in the shape the block's own logic reads: plain values by declared
 * property key, plus the row's write methods.
 *
 * SDK 0.8 delivers each row as a page reference and a typed data snapshot.
 * Flattening it here keeps the data logic (and its tests) independent of the
 * SDK's shapes, which have changed before and will again.
 */

/** A date as the block reads it: the start, split into date and time. */
export type RowDate = { start_date: string; start_time?: string }

/** One entry of a Files & media property. Notion-hosted links are signed and expire. */
export type RowFile = { name: string; url: string; hosted: boolean; expiresAt?: string }

export type RowValue = string | number | boolean | RowDate | string[] | RowFile[] | null | undefined

/** What a write returns, from the SDK or from the block's own timeout. */
export type WriteResult = { status: "success" } | { status: "error"; error: { message: string } }

export type Row = {
  id: string
  propertiesByKey: Record<string, RowValue>
  update(args: { properties: NotionPagePropertyWrites }): Promise<WriteResult>
  archive(): Promise<WriteResult>
  /** Read the row again, for fresh file links. Null if Notion can't be reached. */
  reload(): Promise<Record<string, RowValue> | null>
}

function joinText(items: readonly Record<string, unknown>[] | null): string {
  if (!items) return ""
  return items
    .map((item) => {
      if (typeof item.plainText === "string") return item.plainText
      const text = item.text as { content?: unknown } | undefined
      return typeof text?.content === "string" ? text.content : ""
    })
    .join("")
}

/** One typed property value, as the plain value the block reads. A cell the viewer can't read reads as empty. */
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
    case "date": {
      const start = value.date?.start
      if (!start) return undefined
      const [date, time] = start.split("T")
      return time ? { start_date: date, start_time: time.slice(0, 5) } : { start_date: date }
    }
    case "url":
      return value.url ?? undefined
    case "multi_select":
      return value.multiSelect.map((option) => option.name ?? "").filter(Boolean)
    case "files":
      return value.files.flatMap((item): RowFile[] => {
        if (item.type === "file") return [{ name: item.name, url: item.file.url, hosted: true, expiresAt: item.file.expiryTime }]
        if (item.type === "external") return [{ name: item.name, url: item.external.url, hosted: false }]
        return []
      })
    default:
      return undefined
  }
}

function plainValues(data: NotionPageData): Record<string, RowValue> {
  const propertiesByKey: Record<string, RowValue> = {}
  for (const [key, value] of Object.entries(data.getPropertiesByKey())) propertiesByKey[key] = plainValue(value)
  return propertiesByKey
}

function toRow(page: NotionPage<Extract<PageTarget, { pageId: string }>>, propertiesByKey: Record<string, RowValue>): Row {
  return {
    id: page.target.pageId,
    propertiesByKey,
    update: (args) => page.updateByKey(args),
    archive: () => page.archive(),
    reload: async () => {
      const result = await page.get()
      return result.status === "success" ? plainValues(result.data) : null
    },
  }
}

/** Flatten a query snapshot's items into rows keyed by declared property. */
export function toRows(items: readonly DataSourceQueryItem[]): Row[] {
  return items.map(({ page, data }) => toRow(page, plainValues(data)))
}

export type RowsQuery = {
  rows: Row[]
  /** The bound source's property IDs by declared key; a key with no column is absent. */
  propertyIdsByKey: Record<string, string | undefined>
  isLoading: boolean
  hasMore: boolean
  error?: { message: string }
}

/**
 * Subscribe to a declared data source's rows. A failed query keeps the last
 * rows it had, as the SDK does, and reports the error alongside them.
 */
export function useRows(
  dataSourceKey: string,
  options: { filter?: DataSourceQueryOptions["filter"]; limit: number }
): RowsQuery {
  const query = NotionDataSource.fromKey(dataSourceKey).createQuery(options.filter ? { filter: options.filter } : {})
  const snapshot = useQuerySubscription(query, { limit: options.limit })
  const schemas = useSchemasByKey(dataSourceKey)
  const rows = useMemo(() => toRows(snapshot.items), [snapshot.items])
  const propertyIdsByKey = useMemo(() => {
    const ids: Record<string, string | undefined> = {}
    for (const [key, schema] of Object.entries(schemas)) if (schema) ids[key] = schema.id
    return ids
  }, [schemas])
  return {
    rows,
    propertyIdsByKey,
    isLoading: snapshot.status === "loading",
    hasMore: snapshot.hasMore,
    error: snapshot.status === "error" ? snapshot.error : undefined,
  }
}

/** Create a row in a declared data source, as a row the block can keep writing to. */
export async function createRow(
  dataSourceKey: string,
  properties: NotionPagePropertyWrites
): Promise<{ status: "success"; row: Row } | { status: "error"; error: { message: string } }> {
  const created = await createPage({ parent: { type: "data_source_key", dataSourceKey }, properties })
  if (created.status === "error") return created
  return { status: "success", row: toRow(created.page, {}) }
}

export type SourceProperty = NotionPropertySchema & { id: string }

/**
 * The bound data source's property schemas by declared key, for things the
 * rows don't carry (status options and groups, which columns exist). Empty
 * until the source loads.
 */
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
