import { openExternalUrl } from "@notionhq/custom-blocks/navigation"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import {
  docHasMark,
  docPlainText,
  docSharedValue,
  editDoc,
  formatRange,
  insertLines,
  lineStarts,
  lineText,
  locate,
  sameDoc,
  SEP,
  setType,
  setTypes,
  sharedType,
  shortcutFor,
  sliceDoc,
  toggleChecked,
  type Doc,
  type Line,
  type LineType,
  type Offsets,
} from "./doc"
import { docOffsetOf, readDoc, readDocSelection, renderDoc, writeDocSelection } from "./docDom"
import { selectionBox } from "./editorDom"
import { FormatToolbar, type Panel, type ToolbarState } from "./FormatToolbar"
import { LineTypeIcon, matchOptions } from "./lineTypes"
import { linesFromHtml, linesFromText, type PasteNode } from "./pasteContent"
import { applyStyle, clearFormatting, toggleMark, type Mark } from "./richText"
import { usePopoverSpace } from "./usePopoverSpace"

type DocEditorProps = {
  /** The saved document. Ignored while it is being edited. */
  doc: Doc
  placeholder: string
  /** Whether this viewer may edit. When false, links still work. */
  editable: boolean
  /** The block's root, which the selection menu is positioned in. */
  container: HTMLElement | null
  /** Called when editing ends with a changed document, or when a to-do is ticked. */
  onCommit: (doc: Doc) => void
  onEditingChange: (editing: boolean) => void
}

type Snapshot = { doc: Doc; selection: Offsets }

type Menu = ToolbarState & {
  anchor: { left: number; top: number }
  selection: Offsets
  startWith: Panel
  lineType: LineType | null
}

const MARK_KEYS: Record<string, Mark> = { b: "bold", i: "italic", u: "underline", e: "code" }

/** Notion's block shortcuts: ⌘⌥0 text, 1–3 headings, 4 to-do, 5 bullet, 6 numbered. */
const TYPE_KEYS: Record<string, LineType> = {
  "0": "p",
  "1": "h1",
  "2": "h2",
  "3": "h3",
  "4": "todo",
  "5": "bullet",
  "6": "number",
}

/**
 * The callout's content, edited in place as in a Notion callout: click and
 * type, `#` or `-` and a space to start a heading or a list, Enter for a new
 * line, select to format. Every change goes through the document model and the
 * DOM is redrawn from it, as in the house text editor; only IME composition is
 * left to the browser.
 *
 * Nothing is written while typing. The document is saved once, when focus
 * leaves it or Esc is pressed. Ticking a to-do saves straight away.
 */
export function DocEditor({ doc, placeholder, editable, container, onCommit, onEditingChange }: DocEditorProps) {
  const root = useRef<HTMLDivElement>(null)
  const model = useRef<Doc>(doc)
  const editing = useRef(false)
  const history = useRef<{ undo: Snapshot[]; redo: Snapshot[]; lastTyped: number }>({ undo: [], redo: [], lastTyped: 0 })
  const [menu, setMenu] = useState<Menu | null>(null)
  const [menuNode, setMenuNode] = useState<HTMLDivElement | null>(null)
  const [empty, setEmpty] = useState(false)
  // The / menu: where the slash is (flat offset), what's been typed after it, and the highlighted option.
  const [slash, setSlashState] = useState<Slash | null>(null)
  const slashRef = useRef<Slash | null>(null)
  const [slashNode, setSlashNode] = useState<HTMLDivElement | null>(null)
  const setSlash = useCallback((next: Slash | null) => {
    slashRef.current = next
    setSlashState(next)
  }, [])
  // Text dragged from inside the card, so a drop moves it rather than copying it.
  const dragSource = useRef<Offsets | null>(null)

  usePopoverSpace(container, slash ? slashNode : null)
  const menuKey = useRef(0)

  usePopoverSpace(container, menu ? menuNode : null)

  const draw = useCallback(
    (next: Doc) => {
      const node = root.current
      if (!node) return
      renderDoc(node, next, !editable)
      setEmpty(next.length === 1 && next[0].type === "p" && !lineText(next[0]))
    },
    [editable]
  )

  // Show the saved document whenever it is not being edited.
  useLayoutEffect(() => {
    if (editing.current) return
    model.current = doc
    draw(doc)
  }, [doc, draw])

  const describe = useCallback(
    (selection: Offsets, startWith: Panel = "none"): Menu | null => {
      if (!container || selection.start === selection.end) return null
      const box = selectionBox(container)
      if (!box) return null
      const current = model.current
      return {
        selection,
        startWith,
        anchor: { left: box.left, top: box.bottom + 6 },
        marks: {
          bold: docHasMark(current, selection, "bold"),
          italic: docHasMark(current, selection, "italic"),
          underline: docHasMark(current, selection, "underline"),
          strikethrough: docHasMark(current, selection, "strikethrough"),
          code: docHasMark(current, selection, "code"),
        },
        colour: docSharedValue(current, selection, "colour"),
        href: docSharedValue(current, selection, "href"),
        lineType: sharedType(current, selection),
      }
    },
    [container]
  )

  /** Apply an edit: record it for undo, redraw, and put the selection back. */
  const change = useCallback(
    (next: Doc, selection: Offsets, kind: "typing" | "other" = "other") => {
      const node = root.current
      if (!node) return
      const before = readDocSelection(node, model.current) ?? selection
      const now = Date.now()
      const log = history.current
      // Consecutive typing is undone a burst at a time, not a letter at a time.
      if (kind !== "typing" || now - log.lastTyped > 1000) {
        log.undo.push({ doc: model.current, selection: before })
        if (log.undo.length > 100) log.undo.shift()
      }
      log.lastTyped = kind === "typing" ? now : 0
      log.redo = []
      model.current = next
      draw(next)
      writeDocSelection(node, next, selection)
      setMenu((open) => (open ? describe(selection) : open))

      // Keep the / menu's query in step with what's typed after the slash; close
      // it once the slash is gone, the caret leaves, or a space finds nothing.
      const open = slashRef.current
      if (open) {
        const flat = docPlainText(next)
        const query = flat.slice(open.at + 1, selection.start)
        const gone =
          selection.start !== selection.end ||
          flat[open.at] !== "/" ||
          selection.start <= open.at ||
          /\n/.test(query) ||
          query.length > 24 ||
          (/\s$/.test(query) && matchOptions(query).length === 0)
        setSlash(gone ? null : { ...open, query, active: open.query === query ? open.active : 0 })
      }
    },
    [describe, draw, setSlash]
  )

  const restore = useCallback(
    (from: "undo" | "redo") => {
      const node = root.current
      const log = history.current
      const snapshot = log[from].pop()
      if (!node || !snapshot) return
      const other = from === "undo" ? "redo" : "undo"
      log[other].push({ doc: model.current, selection: readDocSelection(node, model.current) ?? snapshot.selection })
      log.lastTyped = 0
      model.current = snapshot.doc
      draw(snapshot.doc)
      writeDocSelection(node, snapshot.doc, snapshot.selection)
    },
    [draw]
  )

  // Input arrives as `beforeinput`, which says what the user meant before the
  // browser touches the DOM.
  useEffect(() => {
    const node = root.current
    if (!node || !editable) return

    function onBeforeInput(event: InputEvent) {
      if (!node) return
      const type = event.inputType
      if (type === "insertCompositionText") return // Left to the browser; read back on compositionend.

      if (type === "historyUndo" || type === "historyRedo") {
        event.preventDefault()
        restore(type === "historyUndo" ? "undo" : "redo")
        return
      }

      const current = model.current
      const target = event.getTargetRanges()[0]
      const range: Offsets | null = target
        ? {
            start: docOffsetOf(node, current, target.startContainer, target.startOffset),
            end: docOffsetOf(node, current, target.endContainer, target.endOffset),
          }
        : readDocSelection(node, current)
      if (!range) return
      event.preventDefault()

      const collapsed = range.start === range.end
      const at = locate(current, range.start)
      const here = current[at.line]
      const lineStart = lineStarts(current)[at.line]

      // `#`, `-`, `1.` or `[]` then a space at the start of a line changes the
      // line's type, whatever it was (so `###` turns a heading 1 into a heading 3).
      if (type === "insertText" && event.data === " " && collapsed) {
        const shortcut = shortcutFor(lineText(here).slice(0, at.offset))
        if (shortcut && shortcut !== here.type) {
          setSlash(null)
          const trimmed = editDoc(current, lineStart, range.start, "")
          change(setType(trimmed, at.line, shortcut), { start: lineStart, end: lineStart })
          return
        }
      }

      // Enter on an empty list item or heading turns it back into text, as in Notion.
      if (type === "insertParagraph" && collapsed && !lineText(here) && here.type !== "p") {
        change(setType(current, at.line, "p"), range)
        return
      }

      // Backspace at the start of a heading, list item or to-do turns it into text first.
      if (type === "deleteContentBackward" && collapsed && at.offset === 0 && here.type !== "p") {
        change(setType(current, at.line, "p"), range)
        return
      }

      // Pasted content keeps its headings, lists, to-dos and marks, in the card's colours.
      if (type === "insertFromPaste" || type === "insertFromDrop") {
        const lines = readTransfer(event.dataTransfer)
        if (!lines) return
        const placed = insertLines(current, range.start, range.end, lines)
        change(placed.doc, { start: placed.caret, end: placed.caret })
        return
      }

      let text: string | null = null
      if (type === "insertText" || type === "insertReplacementText") {
        text = event.data ?? event.dataTransfer?.getData("text/plain") ?? ""
      } else if (type === "insertParagraph") {
        text = SEP
      } else if (type === "insertLineBreak") {
        text = "\n"
      } else if (type.startsWith("delete")) {
        text = ""
        if (collapsed && !target) {
          if (type === "deleteContentBackward") range.start = Math.max(0, range.start - 1)
          else if (type === "deleteContentForward") range.end += 1
        }
      } else {
        return // Formatting commands from the browser's own menus are ignored.
      }

      const next = editDoc(current, range.start, range.end, text)
      const caret = range.start + text.length
      // A slash at the start of a line or after a space opens the / menu, as in Notion.
      const before = range.start === 0 ? "" : docPlainText(current)[range.start - 1]
      if (type === "insertText" && text === "/" && collapsed && (!before || /\s/.test(before))) {
        const box = container ? selectionBox(container) : null
        setSlash({ at: range.start, query: "", active: 0, anchor: box ? { left: box.left, top: box.bottom + 6 } : null })
      }
      change(next, { start: caret, end: caret }, type === "insertText" ? "typing" : "other")
      if (slashRef.current?.at === range.start && !slashRef.current.anchor && container) {
        const box = selectionBox(container)
        if (box) setSlash({ ...slashRef.current, anchor: { left: box.left, top: box.bottom + 6 } })
      }
    }

    // Dropping text or blocks dragged in from the page (or moved within the
    // card) is handled here rather than left to the browser, which would
    // insert its own markup. The drop lands where the pointer is.
    function onDragStart() {
      if (!node) return
      const selection = readDocSelection(node, model.current)
      dragSource.current = selection && selection.start !== selection.end ? selection : null
    }

    function onDragOver(event: DragEvent) {
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = dragSource.current ? "move" : "copy"
    }

    function onDrop(event: DragEvent) {
      if (!node) return
      event.preventDefault()
      const source = dragSource.current
      dragSource.current = null
      const point = caretAt(event.clientX, event.clientY)
      let current = model.current
      let target = point && node.contains(point.node) ? docOffsetOf(node, current, point.node, point.offset) : docPlainText(current).length

      let lines: Line[] | null
      if (source) {
        if (target >= source.start && target <= source.end) return
        lines = sliceDoc(current, source)
        current = editDoc(current, source.start, source.end, "")
        if (target > source.end) target -= source.end - source.start
      } else {
        lines = readTransfer(event.dataTransfer)
      }
      if (!lines) return
      // Start an edit first, so the drop is saved when the card loses focus.
      if (!editing.current) node.focus({ preventScroll: true })
      const placed = insertLines(current, target, target, lines)
      change(placed.doc, { start: target, end: placed.caret })
    }

    function onDragEnd() {
      dragSource.current = null
    }

    function onPaste(event: ClipboardEvent) {
      if (!node) return
      const lines = readTransfer(event.clipboardData)
      if (!lines) return
      event.preventDefault()
      const current = model.current
      const selection = readDocSelection(node, current)
      if (!selection) return
      const placed = insertLines(current, Math.min(selection.start, selection.end), Math.max(selection.start, selection.end), lines)
      change(placed.doc, { start: placed.caret, end: placed.caret })
    }
    node.addEventListener("paste", onPaste)

    function onCompositionEnd() {
      if (!node) return
      const next = readDoc(node, model.current)
      const selection = readDocSelection(node, next) ?? { start: 0, end: 0 }
      change(next, selection)
    }

    node.addEventListener("beforeinput", onBeforeInput)
    node.addEventListener("compositionend", onCompositionEnd)
    node.addEventListener("dragstart", onDragStart)
    node.addEventListener("dragover", onDragOver)
    node.addEventListener("drop", onDrop)
    node.addEventListener("dragend", onDragEnd)
    return () => {
      node.removeEventListener("beforeinput", onBeforeInput)
      node.removeEventListener("compositionend", onCompositionEnd)
      node.removeEventListener("dragstart", onDragStart)
      node.removeEventListener("dragover", onDragOver)
      node.removeEventListener("drop", onDrop)
      node.removeEventListener("dragend", onDragEnd)
      node.removeEventListener("paste", onPaste)
    }
  }, [change, restore, editable, container, setSlash])

  // The selection menu follows the selection, as Notion's does.
  useEffect(() => {
    function onSelectionChange() {
      const node = root.current
      if (!node || !editing.current) return
      if (menuNode?.contains(document.activeElement)) return
      const selection = readDocSelection(node, model.current)
      setMenu(selection && selection.start !== selection.end ? describe(selection) : null)
      // Clicking or arrowing away from the slash closes the / menu.
      const open = slashRef.current
      if (open && (!selection || selection.start !== selection.end || selection.start <= open.at || selection.start > open.at + 1 + open.query.length)) {
        setSlash(null)
      }
    }
    document.addEventListener("selectionchange", onSelectionChange)
    return () => document.removeEventListener("selectionchange", onSelectionChange)
  }, [describe, menuNode, setSlash])

  function format(edit: Parameters<typeof formatRange>[2]) {
    const node = root.current
    const selection = menu?.selection ?? (node && readDocSelection(node, model.current))
    if (!selection || selection.start === selection.end) return
    change(formatRange(model.current, selection, edit), selection)
  }

  /** Replace the slash and its query with nothing, and turn the line into the chosen type. */
  function pickSlash(type: LineType) {
    const open = slashRef.current
    if (!open) return
    const end = open.at + 1 + open.query.length
    const cleared = editDoc(model.current, open.at, end, "")
    setSlash(null)
    change(setType(cleared, locate(cleared, open.at).line, type), { start: open.at, end: open.at })
  }

  function finish() {
    editing.current = false
    setMenu(null)
    setSlash(null)
    history.current.lastTyped = 0
    onEditingChange(false)
    if (!sameDoc(model.current, doc)) onCommit(model.current)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const command = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()
    const node = root.current
    // While the / menu is open, the arrows, Enter and Tab work it, and Esc closes it.
    const open = slashRef.current
    if (open) {
      const options = matchOptions(open.query)
      if (event.key === "Escape") {
        event.preventDefault()
        setSlash(null)
        return
      }
      if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length) {
        event.preventDefault()
        const step = event.key === "ArrowDown" ? 1 : -1
        setSlash({ ...open, active: (open.active + step + options.length) % options.length })
        return
      }
      if ((event.key === "Enter" || event.key === "Tab") && options.length) {
        event.preventDefault()
        pickSlash(options[Math.min(open.active, options.length - 1)].type)
        return
      }
    }
    if (event.key === "Escape" || (command && event.key === "Enter")) {
      event.preventDefault()
      node?.blur()
    } else if (command && event.altKey && TYPE_KEYS[event.key]) {
      event.preventDefault()
      const selection = node && readDocSelection(node, model.current)
      if (!selection) return
      const index = locate(model.current, selection.start).line
      change(setType(model.current, index, TYPE_KEYS[event.key]), selection)
    } else if (command && key === "z") {
      event.preventDefault()
      restore(event.shiftKey ? "redo" : "undo")
    } else if (command && key === "y") {
      event.preventDefault()
      restore("redo")
    } else if (command && event.shiftKey && key === "s") {
      event.preventDefault()
      format((runs, start, end) => toggleMark(runs, start, end, "strikethrough"))
    } else if (command && !event.shiftKey && !event.altKey && MARK_KEYS[key]) {
      event.preventDefault()
      format((runs, start, end) => toggleMark(runs, start, end, MARK_KEYS[key]))
    } else if (command && key === "k") {
      event.preventDefault()
      const selection = node && readDocSelection(node, model.current)
      if (!selection || selection.start === selection.end) return
      menuKey.current += 1
      setMenu(describe(selection, "link"))
    } else if (!editable && (event.key === "Enter" || event.key === " ")) {
      const link = (event.target as HTMLElement).closest<HTMLElement>(".rt-link")
      if (link?.title) {
        event.preventDefault()
        void openExternalUrl(link.title)
      }
    }
  }

  /**
   * Links and to-dos. A link opens (through Notion's own confirmation) when the
   * text isn't being edited, or with ⌘ or Ctrl held while it is; otherwise a
   * click edits, as in Notion. A to-do's box ticks on click.
   */
  function onMouseDown(event: React.MouseEvent) {
    const target = event.target as HTMLElement
    const link = target.closest<HTMLElement>(".rt-link")
    if (link?.title && (!editing.current || event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      void openExternalUrl(link.title)
      return
    }

    const lineEl = target.closest<HTMLElement>(".line-todo")
    if (lineEl && editable) {
      const box = lineEl.getBoundingClientRect()
      const indent = parseFloat(getComputedStyle(lineEl).paddingLeft) || 0
      if (event.clientX - box.left < indent) {
        event.preventDefault()
        const index = Number(lineEl.dataset.line)
        if (editing.current) {
          const selection = root.current && readDocSelection(root.current, model.current)
          change(toggleChecked(model.current, index), selection ?? { start: 0, end: 0 })
        } else {
          onCommit(toggleChecked(doc, index))
        }
      }
    }
  }

  const leaves = (next: EventTarget | null) =>
    !(next instanceof Node) ||
    !(root.current?.contains(next) || menuNode?.contains(next) || slashNode?.contains(next))

  const slashOptions = slash ? matchOptions(slash.query) : []
  const slashElement =
    slash && container && slash.anchor
      ? createPortal(
          <div
            ref={setSlashNode}
            className="format-menu slash-menu"
            role="listbox"
            aria-label="Turn this line into"
            style={{
              left: Math.max(8, Math.min(slash.anchor.left, container.clientWidth - 248)),
              top: slash.anchor.top,
            }}
          >
            <div className="slash-heading">{slashOptions.length ? "Basic blocks" : "No results"}</div>
            {slashOptions.map((option, index) => (
              <button
                key={option.type}
                type="button"
                role="option"
                aria-selected={index === slash.active}
                className={`type-option ${index === slash.active ? "is-selected" : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setSlash({ ...slash, active: index })}
                onClick={() => pickSlash(option.type)}
              >
                <LineTypeIcon type={option.type} />
                <span>{option.label}</span>
                {option.hint ? <kbd>{option.hint}</kbd> : null}
              </button>
            ))}
          </div>,
          container
        )
      : null

  const menuElement =
    menu && container
      ? createPortal(
          <FormatToolbar
            key={menuKey.current}
            {...menu}
            menuRef={setMenuNode}
            onBlur={(event) => {
              if (editing.current && leaves(event.relatedTarget)) finish()
            }}
            onMark={(mark) => format((runs, start, end) => toggleMark(runs, start, end, mark))}
            onColour={(colour) => format((runs, start, end) => applyStyle(runs, start, end, { colour }))}
            onClear={() => format(clearFormatting)}
            onLink={(href) => format((runs, start, end) => applyStyle(runs, start, end, { href: href ?? undefined }))}
            onLineType={(type) => change(setTypes(model.current, menu.selection, type), menu.selection)}
            onDone={() => {
              const node = root.current
              if (!node) return
              node.focus()
              writeDocSelection(node, model.current, menu.selection)
            }}
          />,
          container
        )
      : null

  return (
    <>
      <div
        ref={root}
        className={`doc ${empty ? "is-empty" : ""}`}
        contentEditable={editable}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-readonly={!editable}
        aria-label="Callout content"
        data-placeholder={placeholder}
        spellCheck={editable}
        onFocus={() => {
          if (!editable || editing.current) return
          editing.current = true
          history.current = { undo: [], redo: [], lastTyped: 0 }
          onEditingChange(true)
        }}
        onBlur={(event) => {
          if (editing.current && leaves(event.relatedTarget)) finish()
        }}
        onKeyDown={onKeyDown}
        onMouseDown={onMouseDown}
      />
      {menuElement}
      {slashElement}
    </>
  )
}

type Slash = {
  /** The slash's flat offset. */
  at: number
  query: string
  active: number
  anchor: { left: number; top: number } | null
}

/** Lines from a paste or drop: HTML first (it keeps headings, lists and marks), then plain text. */
function readTransfer(data: DataTransfer | null): Line[] | null {
  if (!data) return null
  const html = data.getData("text/html")
  if (html) {
    const parsed = new DOMParser().parseFromString(html, "text/html")
    const lines = linesFromHtml(parsed.body as unknown as PasteNode)
    if (lines.length) return lines
  }
  const text = data.getData("text/plain")
  return text ? linesFromText(text) : null
}

/** The text position under a point, in whichever form this browser offers. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const withPosition = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null
  }
  const position = withPosition.caretPositionFromPoint?.(x, y)
  if (position) return { node: position.offsetNode, offset: position.offset }
  const range = document.caretRangeFromPoint?.(x, y)
  return range ? { node: range.startContainer, offset: range.startOffset } : null
}
