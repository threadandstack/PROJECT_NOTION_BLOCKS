import type { NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { copyText } from "./clipboard"
import { cssVariables, duplicateHexes, formatColour, type Format, type ParsedColour } from "./colour"
import { ColourRow, type ColourEdit } from "./ColourRow"
import { InlineText } from "./InlineText"
import { suggestName } from "./names"
import {
  COLOUR_ROW_TYPE,
  DEFAULT_SETTINGS,
  findTitleRow,
  LAYOUTS,
  SIZES,
  roleChoices,
  nextPosition,
  readSettings,
  TITLE_ROW_TYPE,
  toColours,
  sameView,
  viewOf,
  writeSettings,
  type Colour,
  type Settings,
  type View,
} from "./palette"
import { AlignPicker } from "./AlignPicker"
import { PasteBox } from "./PasteBox"
import { fromPlainText, fromStored, plainText, sameSegments, toNotionRichText, toStored, type Segment } from "./richText"
import { createRow, useRows, type Row, type WriteResult } from "./rows"
import { Swatch } from "./Swatch"

const DATA_SOURCE_KEY = "colours"
const ROW_LIMIT = 200

/**
 * How long to wait for Notion to answer a write. The bridge never answers a
 * message it rejects, so without a deadline one bad write hangs the block.
 */
const WRITE_TIMEOUT_MS = 10_000

type Toast = { text: string } | { manual: string } | null

/**
 * A colour palette. Each colour is a row in the bound Colours database; one
 * more row holds the heading and the layout. Click a swatch to copy it.
 */
export function App() {
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const [editable, setEditable] = useState(false)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [writeError, setWriteError] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast>(null)

  const { rows, isLoading, hasMore, error } = useRows(DATA_SOURCE_KEY, { limit: ROW_LIMIT })
  const colours = useMemo(() => toColours(rows), [rows])
  const shown = useMemo(() => colours.filter((colour): colour is Colour & { hex: string } => colour.hex !== null), [colours])
  const broken = colours.length - shown.length
  const duplicates = useMemo(() => duplicateHexes(shown), [shown])
  const roles = useMemo(() => roleChoices(colours), [colours])

  // ── Settings and heading, kept on the Title row ──────────────────────────
  const titleRow = useMemo(() => findTitleRow(rows), [rows])
  const savedSettings = useMemo<Settings>(
    () => (titleRow ? readSettings(titleRow.propertiesByKey.notes) ?? DEFAULT_SETTINGS : DEFAULT_SETTINGS),
    [titleRow]
  )
  const savedHeading = useMemo(() => {
    if (!titleRow) return []
    const words = typeof titleRow.propertiesByKey.name === "string" ? titleRow.propertiesByKey.name : ""
    const stored = fromStored(savedSettings.heading)
    return stored && plainText(stored) === words ? stored : fromPlainText(words)
  }, [titleRow, savedSettings.heading])

  // How the palette is shown: everything in Settings except the heading.
  const [pendingView, setPendingView] = useState<View | null>(null)
  const [pendingHeading, setPendingHeading] = useState<Segment[] | null>(null)
  const view: View = pendingView ?? viewOf(savedSettings)
  const { layout, size, contrast: showContrast, roles: showRoles, names: showNames, hexes: showHexes, alignX, alignY } = view
  const heading = pendingHeading ?? savedHeading

  useEffect(() => {
    setPendingHeading((pending) => (pending && sameSegments(pending, savedHeading) ? null : pending))
  }, [savedHeading])
  useEffect(() => {
    setPendingView((pending) => (pending && sameView(pending, viewOf(savedSettings)) ? null : pending))
  }, [savedSettings])

  /** Run a write with a deadline, marking what it affects and showing any failure. */
  const write = useCallback(async (id: string, run: () => Promise<WriteResult>) => {
    setBusy(id)
    setWriteError(null)
    const result = await withTimeout(run)
    if (result.status === "error") setWriteError(result.error.message)
    setBusy(null)
    return result.status === "success"
  }, [])

  // Title-row writes run one at a time, and a second made before the new row
  // shows up in the query updates that row instead of creating another.
  const titleQueue = useRef<Promise<unknown>>(Promise.resolve())
  const createdTitle = useRef<Row | null>(null)
  const latest = useRef({ titleRow, heading, view })
  latest.current = { titleRow, heading, view }

  function saveTitleRow(change: { heading?: Segment[] } & Partial<View>) {
    const { heading: newHeading, ...viewChange } = change
    if (newHeading) setPendingHeading(newHeading)
    if (Object.keys(viewChange).length) setPendingView({ ...view, ...viewChange })
    titleQueue.current = titleQueue.current.then(() =>
      write("title", async () => {
        const now = latest.current
        const words = newHeading ?? now.heading
        const settings: Settings = {
          ...now.view,
          ...viewChange,
          heading: words.length ? toStored(words) : undefined,
        }
        const properties: NotionPagePropertyWrites = {
          name: { type: "title", title: toNotionRichText(words) },
          notes: { type: "rich_text", richText: toNotionRichText(fromPlainText(writeSettings(settings))) },
        }
        const row = now.titleRow ?? createdTitle.current
        if (row) return row.update({ properties })
        const created = await createRow(DATA_SOURCE_KEY, {
          ...properties,
          kind: { type: "select", select: { name: TITLE_ROW_TYPE } },
          position: { type: "number", number: 0 },
        })
        if (created.status === "success") createdTitle.current = created.row
        return created
      })
    )
  }

  // ── Colours ──────────────────────────────────────────────────────────────

  /** Save pasted colours one row at a time, in order. Each write gets its own deadline. */
  async function addColours(parsed: ParsedColour[]) {
    setWriteError(null)
    let position = nextPosition(colours)
    for (const [index, colour] of parsed.entries()) {
      setBusy(`add:${index + 1}/${parsed.length}`)
      const name = colour.name || (await suggestName(colour.hex)) || colour.hex
      const result = await withTimeout(() =>
        createRow(DATA_SOURCE_KEY, {
          name: { type: "title", title: [{ type: "text", text: { content: name } }] },
          hex: { type: "rich_text", richText: [{ type: "text", text: { content: colour.hex } }] },
          position: { type: "number", number: position },
          kind: { type: "select", select: { name: COLOUR_ROW_TYPE } },
        })
      )
      if (result.status === "error") {
        setWriteError(`Saved ${index} of ${parsed.length} colours. ${result.error.message}`)
        setBusy(null)
        return
      }
      position += 1
    }
    setBusy(null)
    setAdding(false)
  }

  function saveColour(colour: Colour, edit: ColourEdit) {
    const properties: NotionPagePropertyWrites = {}
    if (edit.name !== undefined && edit.name !== colour.name) {
      properties.name = { type: "title", title: [{ type: "text", text: { content: edit.name } }] }
    }
    if (edit.hex !== undefined && edit.hex !== colour.hex) {
      properties.hex = { type: "rich_text", richText: [{ type: "text", text: { content: edit.hex } }] }
    }
    if (edit.role !== undefined && edit.role !== colour.role) {
      properties.role = {
        type: "rich_text",
        richText: edit.role ? [{ type: "text", text: { content: edit.role } }] : [],
      }
    }
    if (Object.keys(properties).length === 0) return
    void write(colour.id, () => colour.row.update({ properties }))
  }

  /** Swap with a neighbour. Unpositioned colours take their index, so order settles on first move. */
  function move(index: number, direction: -1 | 1) {
    const colour = colours[index]
    const neighbour = colours[index + direction]
    if (!colour || !neighbour) return
    const here = colour.position ?? index + 1
    const there = neighbour.position ?? index + direction + 1
    void write(colour.id, async () => {
      const moved = await colour.row.update({ properties: { position: { type: "number", number: there } } })
      if (moved.status === "error") return moved
      return neighbour.row.update({ properties: { position: { type: "number", number: here } } })
    })
  }

  function remove(colour: Colour) {
    void write(colour.id, () => colour.row.archive())
  }

  // ── Copying ──────────────────────────────────────────────────────────────

  async function copy(text: string, what: string) {
    if (await copyText(text)) setToast({ text: `Copied ${what}` })
    else setToast({ manual: text })
  }

  function copySwatch(colour: Colour & { hex: string }, format: Format) {
    const text = formatColour(colour.hex, format)
    void copy(text, text)
  }

  function copyAll() {
    void copy(
      cssVariables(shown.map((colour) => ({ name: colour.name, hex: colour.hex }))),
      "the palette as CSS variables"
    )
  }

  useEffect(() => {
    if (!toast || "manual" in toast) return
    const timer = setTimeout(() => setToast(null), 1800)
    return () => clearTimeout(timer)
  }, [toast])

  // ── Render ───────────────────────────────────────────────────────────────

  if (error && rows.length === 0) {
    return (
      <div className="notice notice-error" role="alert">
        Couldn't load the palette: {error.message}
      </div>
    )
  }

  if (isLoading && rows.length === 0) {
    return (
      <div className="notice" aria-busy="true">
        Loading palette…
      </div>
    )
  }

  const empty = colours.length === 0
  const showPaste = adding || empty
  const saving = busy?.startsWith("add") ?? false
  const progress = busy?.startsWith("add:") ? busy.slice(4).replace("/", " of ") : null

  return (
    <main ref={setRoot} className={`palette-root size-${size} ${editable ? "is-editable" : ""}`}>
      {/*
        The heading and the controls share a row, so the controls never sit on
        top of the heading. At rest the controls are hidden; hovering the block
        (or tabbing into it) brings them in. In edit mode they stay put.
      */}
      <div className="palette-header">
        <div className="palette-title" role="heading" aria-level={3}>
          <InlineText
            segments={heading}
            placeholder="Untitled palette"
            container={root}
            onEditingChange={() => undefined}
            onCommit={(segments) => saveTitleRow({ heading: segments })}
          />
        </div>

        {!empty ? (
          <div className="palette-toolbar">
            {editable ? (
              <>
                <div className="segmented" role="group" aria-label="Layout">
                  {LAYOUTS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={layout === option.value ? "is-active" : ""}
                      aria-pressed={layout === option.value}
                      disabled={busy === "title"}
                      onClick={() => option.value !== layout && saveTitleRow({ layout: option.value })}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <div className="segmented" role="group" aria-label="Size">
                  {SIZES.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={size === option.value ? "is-active" : ""}
                      aria-pressed={size === option.value}
                      disabled={busy === "title"}
                      onClick={() => option.value !== size && saveTitleRow({ size: option.value })}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <AlignPicker
                  x={alignX}
                  y={alignY}
                  disabled={busy === "title"}
                  onChange={(next) => saveTitleRow({ alignX: next.x, alignY: next.y })}
                />
                <Toggle
                  label="Names"
                  title="Show each colour's name on its swatch"
                  on={showNames}
                  disabled={busy === "title"}
                  onChange={(on) => saveTitleRow({ names: on })}
                />
                <Toggle
                  label="Hex codes"
                  title="Show each colour's hex code on its swatch"
                  on={showHexes}
                  disabled={busy === "title"}
                  onChange={(on) => saveTitleRow({ hexes: on })}
                />
                <Toggle
                  label="Roles"
                  title="Show each colour's role, such as Primary or Accent, on its swatch"
                  on={showRoles}
                  disabled={busy === "title"}
                  onChange={(on) => saveTitleRow({ roles: on })}
                />
                <Toggle
                  label="Contrast"
                  title="Show each colour's contrast against white and black"
                  on={showContrast}
                  disabled={busy === "title"}
                  onChange={(on) => saveTitleRow({ contrast: on })}
                />
              </>
            ) : (
              <button type="button" className="ghost-button" onClick={copyAll} disabled={shown.length === 0}>
                Copy CSS
              </button>
            )}
            <button
              type="button"
              className={editable ? "primary-button" : "ghost-button"}
              onClick={() => {
                setEditable((current) => !current)
                setAdding(false)
              }}
            >
              {editable ? "Done" : "Edit palette"}
            </button>
          </div>
        ) : null}
      </div>

      {writeError ? (
        <div className="notice notice-error" role="alert">
          {writeError}
        </div>
      ) : null}

      {shown.length > 0 ? (
        <ul className={`tiles tiles-${layout} align-x-${alignX} align-y-${alignY}`}>
          {shown.map((colour, index) => (
            <Swatch
              key={colour.id}
              colour={colour}
              layout={layout}
              index={index}
              count={shown.length}
              showName={showNames}
              showHex={showHexes}
              showContrast={showContrast}
              showRole={showRoles}
              container={root}
              onCopy={(format) => copySwatch(colour, format)}
            />
          ))}
        </ul>
      ) : null}

      {editable && !empty ? (
        <ol className="colour-rows">
          {colours.map((colour, index) => (
            <ColourRow
              key={colour.id}
              colour={colour}
              duplicate={colour.hex !== null && duplicates.has(colour.hex)}
              roles={roles}
              busy={busy === colour.id}
              canMoveUp={index > 0}
              canMoveDown={index < colours.length - 1}
              onSave={(edit) => saveColour(colour, edit)}
              onMove={(direction) => move(index, direction)}
              onRemove={() => remove(colour)}
            />
          ))}
        </ol>
      ) : null}


      {!editable && broken > 0 ? (
        <p className="field-note">
          {broken === 1 ? "One colour has" : `${broken} colours have`} a hex code that isn't valid. Choose “Edit
          palette” to fix {broken === 1 ? "it" : "them"}.
        </p>
      ) : null}

      {showPaste ? (
        <PasteBox
          first={empty}
          saving={saving}
          progress={progress}
          onSave={(parsed) => void addColours(parsed)}
          onCancel={empty ? undefined : () => setAdding(false)}
        />
      ) : null}

      {editable && !adding ? (
        <div className="palette-footer">
          <button type="button" className="add-button" disabled={busy !== null} onClick={() => setAdding(true)}>
            + Add colours
          </button>
        </div>
      ) : null}

      {hasMore ? (
        <p className="field-note">Showing the first {ROW_LIMIT} colours. This palette has more.</p>
      ) : null}

      {toast ? (
        "manual" in toast ? (
          <div className="toast toast-manual" role="dialog" aria-label="Copy manually">
            <span>Notion blocked copying. Select and copy:</span>
            <input
              readOnly
              value={toast.manual}
              ref={(input) => input?.select()}
              onFocus={(event) => event.currentTarget.select()}
              aria-label="Text to copy"
            />
            <button type="button" className="ghost-button" onClick={() => setToast(null)}>
              Close
            </button>
          </div>
        ) : (
          <div className="toast" role="status">
            {toast.text}
          </div>
        )
      ) : null}
    </main>
  )
}

async function withTimeout(run: () => Promise<WriteResult>): Promise<WriteResult> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<WriteResult>((resolve) => {
    timer = setTimeout(
      () =>
        resolve({
          status: "error",
          error: { message: "Notion didn't respond to that change. It may not have been saved." },
        }),
      WRITE_TIMEOUT_MS
    )
  })
  try {
    return await Promise.race([run(), timeout])
  } catch (cause) {
    return { status: "error", error: { message: cause instanceof Error ? cause.message : String(cause) } }
  } finally {
    clearTimeout(timer)
  }
}

/** An on/off switch with its label, drawn like Notion's own toggles. */
function Toggle({
  label,
  title,
  on,
  disabled,
  onChange,
}: {
  label: string
  title: string
  on: boolean
  disabled: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <button
      type="button"
      className={`toggle-button ${on ? "is-on" : ""}`}
      aria-pressed={on}
      disabled={disabled}
      title={title}
      onClick={() => onChange(!on)}
    >
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
      {label}
    </button>
  )
}
