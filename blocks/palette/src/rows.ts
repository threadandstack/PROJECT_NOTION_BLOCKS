import type { NotionPropertySchema } from "@notionhq/custom-blocks"
import type {
  DataSourceQueryItem,
  DataSourceQueryOptions,
  NotionDataSourceSchema,
} from "@notionhq/custom-blocks/data-sources"
import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { NotionPagePropertyInputMap, NotionPagePropertyValue } from "@notionhq/custom-blocks/pages"
import { createPage } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useState } from "react"

/**
 * Rows in the shape the block's own logic reads: plain values by declared
 * property key, plus the row's write methods.
 *
 * SDK 0.7 delivers each row as a page reference and a typed data snapshot.
 * Flattening it here keeps the data logic (and its tests) independent of the
 * SDK's shapes, which have changed before and will again.
 */

/** A date as the block reads it: the start, split into date and time. */
export type RowDate = { start_date: string; start_time?: string }

export type RowValue = string | number | boolean | RowDate | null | undefined

/** What a write returns, from the SDK or from the block's own timeout. */
export type WriteResult = { status: "success" } | { status: "error"; error: { message: string } }

export type Row = {
  id: string
  propertiesByKey: Record<string, RowValue>
  update(args: { properties: NotionPagePropertyInputMap }): Promise<WriteResult>
  archive(): Promise<WriteResult>
}

function joinText(items: readonly Record<string, unknown>[]): string {
  return items
    .map((item) => {
      if (typeof item.plain_text === "string") return item.plain_text
      const text = item.text as { content?: unknown } | undefined
      return typeof text?.content === "string" ? text.content : ""
    })
    .join("")
}

/** One typed property value, as the plain value the block reads. */
export function plainValue(value: NotionPagePropertyValue | null): RowValue {
  if (!value) return undefined
  switch (value.type) {
    case "title":
      return joinText(value.title)
    case "rich_text":
      return joinText(value.rich_text)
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
    default:
      return undefined
  }
}

/** Flatten a query snapshot's items into rows keyed by declared property. */
export function toRows(items: DataSourceQueryItem[], propertyIdsByKey: Record<string, string | undefined>): Row[] {
  const keys = Object.keys(propertyIdsByKey)
  return items.map(({ page, data }) => {
    const propertiesByKey: Record<string, RowValue> = {}
    for (const key of keys) propertiesByKey[key] = plainValue(data.getPropertyByKey(key))
    return {
      id: page.getKey(),
      propertiesByKey,
      update: (args) => page.updateByKey(args),
      archive: () => page.archive(),
    }
  })
}

export type RowsQuery = {
  rows: Row[]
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
  const result = useQuerySubscription(query, { limit: options.limit })
  const snapshot = result.status === "success" ? result.value : undefined
  const rows = useMemo(
    () => (snapshot ? toRows(snapshot.items, snapshot.propertyIdsByKey) : []),
    [snapshot]
  )
  if (result.status === "loading") return { rows, propertyIdsByKey: {}, isLoading: true, hasMore: false }
  if (result.status === "error") {
    return { rows, propertyIdsByKey: {}, isLoading: false, hasMore: false, error: result.error }
  }
  return {
    rows,
    propertyIdsByKey: result.value.propertyIdsByKey,
    isLoading: result.value.isLoading,
    hasMore: result.value.hasMore,
    error: result.value.error,
  }
}

/** Create a row in a declared data source, as a row the block can keep writing to. */
export async function createRow(
  dataSourceKey: string,
  properties: NotionPagePropertyInputMap
): Promise<{ status: "success"; row: Row } | { status: "error"; error: { message: string } }> {
  const created = await createPage({ parent: { type: "data_source_key", dataSourceKey }, properties })
  if (created.status === "error") return created
  const { page } = created
  return {
    status: "success",
    row: {
      id: page.getKey(),
      propertiesByKey: {},
      update: (args) => page.updateByKey(args),
      archive: () => page.archive(),
    },
  }
}

/**
 * The bound data source's property schemas by declared key, for things the
 * rows don't carry (status options and groups). Empty until the source loads.
 */
export function useSchemasByKey(dataSourceKey: string): Record<string, NotionPropertySchema | undefined> {
  const [schemas, setSchemas] = useState<Record<string, NotionPropertySchema | undefined>>({})
  useEffect(() => {
    return NotionDataSource.fromKey(dataSourceKey).subscribe((state) => {
      if (state.status !== "success" || state.value.type !== "available") return
      setSchemas(schemasByKey(state.value.schema, state.value.propertyIdsByKey))
    })
  }, [dataSourceKey])
  return schemas
}

function schemasByKey(
  schema: NotionDataSourceSchema,
  ids: Record<string, string | undefined>
): Record<string, NotionPropertySchema | undefined> {
  const byKey: Record<string, NotionPropertySchema | undefined> = {}
  for (const [key, id] of Object.entries(ids)) {
    byKey[key] = id ? (schema.propertiesById[id] as NotionPropertySchema | undefined) : undefined
  }
  return byKey
}
