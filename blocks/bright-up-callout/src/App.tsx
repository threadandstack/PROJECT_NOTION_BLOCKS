import { getInstance } from "@notionhq/custom-blocks"
import { useTheme } from "@notionhq/custom-blocks/react"
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { DATA_SOURCE_KEY, isRefusal, toCard, toProperties, type Look } from "./card"
import { cardColours } from "./cardColour"
import { sameDoc } from "./doc"
import { DocEditor } from "./DocEditor"
import { createRow, useRows, type Row, type WriteResult } from "./rows"
import { SettingsMenu } from "./SettingsMenu"
import { usePopoverSpace } from "./usePopoverSpace"

/**
 * How long to wait for the host to answer a write before giving up on it. The
 * bridge never answers a message the host rejects, so without a deadline one
 * bad write would leave the card waiting for good.
 */
const WRITE_TIMEOUT_MS = 10_000

/** How far the card may grow past its resting edge on each side, in pixels: the room reserved for it. */
const GROW_ROOM = 10

/**
 * One Bright up callout: a card in any colour that sits in a pale tint until
 * someone points at it, then fills with the colour and lifts.
 *
 * Inside, it edits like a Notion callout: click and type, with headings, lists
 * and to-dos from the usual shortcuts. While the text is being edited the icon
 * slot opens the card's colour and icon; at rest the card has no controls.
 * Its content lives in a row of the Bright up callouts database, found by this
 * block's ID and created on the first save, so viewing never writes.
 */
export function App() {
  const blockId = useMemo(() => {
    const instance = getInstance()
    return instance.type === "view" ? instance.viewId : instance.blockId
  }, [])
  const theme = useTheme()
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [cardNode, setCardNode] = useState<HTMLDivElement | null>(null)
  const [editing, setEditing] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuNode, setMenuNode] = useState<HTMLDivElement | null>(null)
  const [writeError, setWriteError] = useState<string | null>(null)
  // No API says whether this viewer may edit. If Notion refuses a save, the
  // card stops offering editing for the rest of the visit.
  const [readOnly, setReadOnly] = useState(false)
  // The pointer has left the frame: drop the hover state even if the browser didn't notice.
  const [pointerOut, setPointerOut] = useState(false)
  const [pending, setPending] = useState<Partial<Look>>({})
  // A colour being dragged in the picker: shown on the card, not yet saved.
  const [preview, setPreview] = useState<string | null>(null)

  usePopoverSpace(container, menuOpen ? menuNode : null)

  const { rows, isLoading, error } = useRows(DATA_SOURCE_KEY, {
    filter: { key: "block", rich_text: { equals: blockId } },
    limit: 5,
  })
  const card = useMemo(() => toCard(pickRow(rows)), [rows])
  const look: Look = {
    doc: pending.doc ?? card.doc,
    icon: pending.icon ?? card.icon,
    colour: pending.colour ?? card.colour,
  }
  const colours = cardColours(preview ?? look.colour, theme === "dark" ? "dark" : "light")

  // Drop each pending change once Notion reports it back.
  useEffect(() => {
    setPending((current) => {
      const next = { ...current }
      if (next.doc && sameDoc(next.doc, card.doc)) delete next.doc
      if (next.icon !== undefined && next.icon === card.icon) delete next.icon
      if (next.colour !== undefined && next.colour === card.colour) delete next.colour
      return Object.keys(next).length === Object.keys(current).length ? current : next
    })
  }, [card])

  // The grow effect has to stay inside the frame, so how much a card grows
  // depends on its width: about 3 per cent, never more than the room reserved.
  useEffect(() => {
    if (!cardNode) return
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width || 1
      const grow = Math.min(1.03, 1 + (2 * GROW_ROOM) / width)
      requestAnimationFrame(() => cardNode.style.setProperty("--grow", grow.toFixed(4)))
    })
    observer.observe(cardNode)
    return () => observer.disconnect()
  }, [cardNode])

  useEffect(() => {
    const out = () => setPointerOut(true)
    const back = () => setPointerOut(false)
    document.documentElement.addEventListener("mouseleave", out)
    document.addEventListener("pointermove", back)
    return () => {
      document.documentElement.removeEventListener("mouseleave", out)
      document.removeEventListener("pointermove", back)
    }
  }, [])

  // Writes run one at a time. The first creates the row; later ones, even if
  // they start before the new row appears in the query, update that same row.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const created = useRef<Row | null>(null)
  const latest = useRef({ card, look })
  latest.current = { card, look }

  const save = useCallback(
    (change: Partial<Look>) => {
      setPending((current) => ({ ...current, ...change }))
      setWriteError(null)
      queue.current = queue.current.then(async () => {
        const { card: saved, look: shown } = latest.current
        const row = saved.row ?? created.current
        const properties = toProperties(row ? change : { ...shown, ...change })
        const result = await withTimeout(async (): Promise<WriteResult> => {
          if (row) return row.update({ properties })
          const made = await createRow(DATA_SOURCE_KEY, {
            ...properties,
            block: { type: "rich_text", rich_text: [{ type: "text", text: { content: blockId } }] },
          })
          if (made.status === "success") created.current = made.row
          return made
        })
        if (result.status === "error") {
          if (isRefusal(result.error.message)) {
            setReadOnly(true)
            setPending({})
            setWriteError("You can view this card but not edit it.")
          } else {
            setWriteError(`Couldn't save that change: ${result.error.message}`)
          }
        }
      })
    },
    [blockId]
  )

  if (error) {
    return (
      <div className="notice notice-error" role="alert">
        Couldn't load the card: {error.message}
      </div>
    )
  }

  if (isLoading && rows.length === 0) {
    return (
      <div className="notice" aria-busy="true">
        Loading card…
      </div>
    )
  }

  const editable = !readOnly
  // With no icon there is nothing to click, so while editing the icon's place
  // offers "Add icon", as Notion does.
  const showIcon = Boolean(look.icon) || (editable && (editing || menuOpen))

  const style = {
    "--tint": colours.tint,
    "--ink": colours.ink,
    "--fill": colours.fill,
    "--fill-ink": colours.fillInk,
  } as CSSProperties

  return (
    <main ref={setContainer} className="bright-root">
      <div
        ref={setCardNode}
        className={[
          "card",
          editing || menuOpen ? "is-editing" : "",
          pointerOut ? "is-pointer-out" : "",
          look.icon ? "has-icon" : "",
        ].join(" ")}
        style={style}
        // A card that can't be edited still takes keyboard focus, so it can be filled without a mouse.
        tabIndex={editable ? undefined : 0}
      >
        {showIcon ? (
          <button
            type="button"
            className={`card-icon ${look.icon ? "" : "is-placeholder"}`}
            aria-label={look.icon ? "Change colour or icon" : "Colour and icon"}
            aria-expanded={menuOpen}
            title="Colour and icon"
            disabled={!editable}
            // Keep the text focused until the menu takes over, so the button
            // doesn't vanish under the pointer mid-click.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {look.icon || <PaletteGlyph />}
          </button>
        ) : null}
        <div className="card-content">
          <DocEditor
            doc={look.doc}
            placeholder={editable ? "Type something, or # and a space for a heading…" : ""}
            editable={editable}
            container={container}
            onEditingChange={setEditing}
            onCommit={(doc) => save({ doc })}
          />
        </div>
      </div>

      {menuOpen ? (
        <SettingsMenu
          icon={look.icon}
          colour={look.colour}
          menuRef={setMenuNode}
          onIcon={(icon) => save({ icon })}
          onColour={(colour) => save({ colour })}
          onPreview={setPreview}
          onClose={() => {
            setPreview(null)
            setMenuOpen(false)
          }}
        />
      ) : null}

      {writeError ? (
        <div className="notice notice-error" role="alert">
          {writeError}
        </div>
      ) : null}
    </main>
  )
}

function pickRow(rows: Row[]): Row | undefined {
  return [...rows].sort((a, b) => a.id.localeCompare(b.id))[0]
}

async function withTimeout(run: () => Promise<WriteResult>): Promise<WriteResult> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<WriteResult>((resolve) => {
    timer = setTimeout(
      () => resolve({ status: "error", error: { message: "Notion didn't respond. Edit the card again to retry." } }),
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

/** A small palette, drawn faintly where the icon would be: the card's colour and icon live here. */
function PaletteGlyph() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path
        d="M10 2.75a7.25 7.25 0 1 0 0 14.5c1 0 1.5-.6 1.5-1.3 0-.9-.8-1.2-.8-2.1 0-.8.6-1.35 1.45-1.35h1.6a3.5 3.5 0 0 0 3.5-3.5c0-3.5-3.25-6.25-7.25-6.25Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="6.5" cy="9" r="1" fill="currentColor" />
      <circle cx="9" cy="6.25" r="1" fill="currentColor" />
      <circle cx="12.5" cy="6.75" r="1" fill="currentColor" />
    </svg>
  )
}
