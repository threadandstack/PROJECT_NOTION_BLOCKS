import { useEffect, useLayoutEffect, useRef, useState } from "react"
import "./pick.css"
import type { Box } from "./pick"
import { between, boxOf, counted, DRAG_START, hits, joined, toggled } from "./pick"

/**
 * Choosing things on the page and removing them, the way a desktop does it:
 * draw a box over rows with the mouse, Ctrl or Cmd click to add one, Shift
 * click for a run, right-click for a small menu, Delete to remove, Ctrl or
 * Cmd Z to bring it back, Escape to let go. On a touch screen, press and hold
 * a row to choose it, then tap others to add them. From the keyboard, Delete
 * on a focused row chooses it and a second Delete removes it. The same file in every Daybreak page.
 *
 * A page marks what can be chosen by spreading `pickable(...)` onto the row's
 * outermost element, and renders one <Picker /> anywhere. Removing a row
 * archives it in Notion, which can be undone, so there is no "are you sure":
 * there is an Undo.
 */

export type Removable = {
  /** Take the row out of its database (Notion's archive). */
  remove(): Promise<{ status: "success" } | { status: "error"; error: { message: string } }>
  /** Put it back. */
  restore(): Promise<{ status: "success" } | { status: "error"; error: { message: string } }>
  open?(): Promise<unknown>
}

const known = new Map<string, { row: Removable; noun: string }>()

/** Mark a row as one that can be chosen. `noun` is what one of them is called: "task", "post". */
export function pickable(row: Removable & { id: string }, noun: string): { "data-pick": string } {
  known.set(row.id, { row, noun })
  return { "data-pick": row.id }
}

const UNDO_FOR = 9000
/** How long a finger rests on a row before it is chosen, and how far it may drift meanwhile. */
const HOLD_FOR = 480
const HOLD_DRIFT = 10

const marked = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>("[data-pick]")].filter((node) => node.offsetParent !== null)
const idOf = (node: Element | null): string | undefined => node?.closest<HTMLElement>("[data-pick]")?.dataset.pick
const within = (target: EventTarget | null, selector: string): boolean => target instanceof Element && target.closest(selector) !== null
const typing = (target: EventTarget | null): boolean => within(target, "input, textarea, select, [contenteditable]:not([contenteditable='false'])")

export function Picker({ onNotice }: { onNotice?: (words: string) => void }) {
  const [chosen, setChosen] = useState<string[]>([])
  const [box, setBox] = useState<Box | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [undo, setUndo] = useState<{ ids: string[]; words: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const chosenRef = useRef(chosen)
  chosenRef.current = chosen
  const anchor = useRef<string | undefined>(undefined)
  const press = useRef<{ x: number; y: number; add: boolean; base: string[]; drawing: boolean } | null>(null)
  const swallowClick = useRef(false)
  // After a press and hold, taps add and drop rows until nothing is chosen.
  const tapping = useRef(false)
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null)
  const undoTimer = useRef<number | undefined>(undefined)

  // The page marks rows; this paints the chosen ones. React leaves an attribute it didn't set alone.
  useLayoutEffect(() => {
    for (const node of document.querySelectorAll<HTMLElement>("[data-pick]")) {
      if (chosen.includes(node.dataset.pick ?? "")) node.setAttribute("data-picked", "")
      else node.removeAttribute("data-picked")
    }
  })

  const remove = async (ids: readonly string[]) => {
    const rows = ids.flatMap((id) => (known.has(id) ? [{ id, ...known.get(id)! }] : []))
    if (rows.length === 0 || busy) return
    setBusy(true)
    setMenu(null)
    const results = await Promise.all(rows.map((one) => one.row.remove().catch(() => ({ status: "error" as const, error: { message: "" } }))))
    const gone = rows.filter((_, at) => results[at].status === "success")
    const stayed = rows.length - gone.length
    setBusy(false)
    setChosen([])
    if (stayed > 0) {
      const why = results.find((result) => result.status === "error")
      onNotice?.(`${stayed === rows.length ? "Nothing was deleted" : `${stayed} couldn't be deleted`}. ${why && why.status === "error" ? why.error.message : ""}`.trim())
    }
    if (gone.length === 0) return
    window.clearTimeout(undoTimer.current)
    setUndo({ ids: gone.map((one) => one.id), words: `${counted(gone.map((one) => one.noun))} deleted` })
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_FOR)
  }

  const putBack = async () => {
    if (!undo) return
    const ids = undo.ids
    window.clearTimeout(undoTimer.current)
    setUndo(null)
    const results = await Promise.all(ids.map((id) => known.get(id)?.row.restore().catch(() => ({ status: "error" as const, error: { message: "" } }))))
    const failed = results.filter((result) => !result || result.status === "error").length
    if (failed > 0) onNotice?.(`${failed} couldn't be put back. They are in the database's archive in Notion.`)
  }

  const removeRef = useRef(remove)
  removeRef.current = remove
  const putBackRef = useRef(putBack)
  putBackRef.current = putBack
  const undoRef = useRef(undo)
  undoRef.current = undo

  useEffect(() => {
    const down = (event: PointerEvent) => {
      if (within(event.target, ".pick-ui")) return
      setMenu(null)
      // A box is drawn with a mouse or a pen. A finger scrolls, so it chooses by resting on a row.
      if (event.pointerType === "touch") {
        const id = event.target instanceof Element && !typing(event.target) ? idOf(event.target) : undefined
        if (!id) return
        const timer = window.setTimeout(() => {
          hold.current = null
          tapping.current = true
          swallowClick.current = true
          anchor.current = id
          setChosen((now) => joined(now, [id]))
        }, HOLD_FOR)
        hold.current = { timer, x: event.clientX, y: event.clientY }
        return
      }
      if (event.button !== 0) return
      if (typing(event.target) || within(event.target, "[draggable='true'], [data-drags], [data-no-pick]")) return
      press.current = { x: event.clientX, y: event.clientY, add: event.ctrlKey || event.metaKey || event.shiftKey, base: chosenRef.current, drawing: false }
    }
    const letGo = () => {
      if (hold.current) window.clearTimeout(hold.current.timer)
      hold.current = null
    }
    const move = (event: PointerEvent) => {
      if (hold.current && Math.hypot(event.clientX - hold.current.x, event.clientY - hold.current.y) > HOLD_DRIFT) letGo()
      const start = press.current
      if (!start) return
      if (!start.drawing) {
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_START) return
        start.drawing = true
        document.documentElement.classList.add("is-picking")
        window.getSelection()?.removeAllRanges()
      }
      const drawn = boxOf(start.x, start.y, event.clientX, event.clientY)
      const touched = hits(
        drawn,
        marked().map((node) => ({ id: node.dataset.pick ?? "", box: node.getBoundingClientRect() }))
      )
      setBox(drawn)
      setChosen(start.add ? joined(start.base, touched) : touched)
    }
    const up = () => {
      letGo()
      // The tap that ends a press and hold is swallowed if it comes; if it never comes, the next real tap must not be.
      if (swallowClick.current) window.setTimeout(() => (swallowClick.current = false), 350)
      const start = press.current
      press.current = null
      if (!start?.drawing) return
      document.documentElement.classList.remove("is-picking")
      setBox(null)
      // The click that ends a drawn box must not open whatever is under it.
      swallowClick.current = true
      window.setTimeout(() => (swallowClick.current = false), 0)
    }
    const click = (event: MouseEvent) => {
      if (swallowClick.current) {
        swallowClick.current = false
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (within(event.target, ".pick-ui")) return
      const id = event.target instanceof Element ? idOf(event.target) : undefined
      if (chosenRef.current.length === 0) tapping.current = false
      if (id && (event.ctrlKey || event.metaKey || tapping.current)) {
        event.preventDefault()
        event.stopPropagation()
        anchor.current = id
        setChosen((now) => toggled(now, id))
        return
      }
      if (id && event.shiftKey) {
        event.preventDefault()
        event.stopPropagation()
        const order = marked().map((node) => node.dataset.pick ?? "")
        setChosen((now) => joined(now, between(order, anchor.current ?? now[now.length - 1] ?? id, id)))
        return
      }
      if (chosenRef.current.length > 0) setChosen([])
    }
    const context = (event: MouseEvent) => {
      if (typing(event.target) || within(event.target, ".pick-ui")) return
      const id = event.target instanceof Element ? idOf(event.target) : undefined
      if (!id) return
      event.preventDefault()
      if (!chosenRef.current.includes(id)) setChosen([id])
      anchor.current = id
      setMenu({ x: event.clientX, y: event.clientY })
    }
    const key = (event: KeyboardEvent) => {
      if (typing(event.target)) return
      if (event.key === "Escape") {
        setMenu(null)
        if (chosenRef.current.length > 0) setChosen([])
        return
      }
      // Nothing chosen yet: Delete on a focused row chooses it, so the next Delete is deliberate.
      if (event.key === "Delete" && chosenRef.current.length === 0) {
        const id = idOf(document.activeElement)
        if (!id) return
        event.preventDefault()
        anchor.current = id
        setChosen([id])
        return
      }
      if ((event.key === "Delete" || event.key === "Backspace") && chosenRef.current.length > 0) {
        event.preventDefault()
        void removeRef.current(chosenRef.current)
        return
      }
      // Ctrl or Cmd Z brings back what was just deleted, for as long as Undo is on offer.
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z" && undoRef.current) {
        event.preventDefault()
        void putBackRef.current()
      }
    }
    document.addEventListener("pointerdown", down, true)
    document.addEventListener("pointermove", move, true)
    document.addEventListener("pointerup", up, true)
    document.addEventListener("pointercancel", up, true)
    document.addEventListener("click", click, true)
    document.addEventListener("contextmenu", context, true)
    document.addEventListener("keydown", key)
    return () => {
      document.removeEventListener("pointerdown", down, true)
      document.removeEventListener("pointermove", move, true)
      document.removeEventListener("pointerup", up, true)
      document.removeEventListener("pointercancel", up, true)
      document.removeEventListener("click", click, true)
      document.removeEventListener("contextmenu", context, true)
      document.removeEventListener("keydown", key)
      document.documentElement.classList.remove("is-picking")
      letGo()
    }
  }, [])

  useEffect(() => () => window.clearTimeout(undoTimer.current), [])

  const nouns = chosen.flatMap((id) => (known.has(id) ? [known.get(id)!.noun] : []))
  const what = counted(nouns)
  const single = chosen.length === 1 ? known.get(chosen[0]) : undefined

  return (
    <div className="pick-ui">
      {box && <div className="pick-box" style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }} aria-hidden="true" />}

      {menu && nouns.length > 0 && (
        <div className="pick-menu" role="menu" style={{ left: Math.min(menu.x, window.innerWidth - 196), top: Math.min(menu.y, window.innerHeight - 96) }}>
          {single?.row.open && (
            <button
              type="button"
              role="menuitem"
              className="pick-item"
              onClick={() => {
                setMenu(null)
                setChosen([])
                void single.row.open?.()
              }}
            >
              Open
            </button>
          )}
          <button type="button" role="menuitem" className="pick-item is-delete" disabled={busy} onClick={() => void remove(chosen)}>
            {nouns.length === 1 ? "Delete" : `Delete ${what}`}
            <kbd className="pick-key">Del</kbd>
          </button>
        </div>
      )}

      {nouns.length > 0 && !menu && !box && (
        <div className="pick-bar" role="status">
          <span className="pick-count">{what} selected</span>
          <button type="button" className="pick-act is-delete" disabled={busy} onClick={() => void remove(chosen)}>
            Delete
          </button>
          <button type="button" className="pick-act" onClick={() => setChosen([])}>
            Clear
          </button>
        </div>
      )}

      {undo && nouns.length === 0 && (
        <div className="pick-bar" role="status">
          <span className="pick-count">{undo.words}</span>
          <button type="button" className="pick-act" onClick={() => void putBack()}>
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
