import { lineStarts, lineText, numberFor, type Doc, type Offsets } from "./doc.ts"
import { readRuns, renderRuns } from "./editorDom.ts"

/**
 * The callout's document in the DOM, kept outside React (React re-rendering a
 * contenteditable element moves the caret). Each line is a <div data-line>
 * whose runs are drawn by the shared `renderRuns`; positions are read back as
 * flat offsets, with each line break counting as one character.
 */

/** Draw the document into the editable element. */
export function renderDoc(root: HTMLElement, doc: Doc, linksFocusable: boolean): void {
  const lines = doc.map((item, index) => {
    const element = document.createElement("div")
    element.dataset.line = String(index)
    element.className = `line line-${item.type}`
    if (item.type === "todo") element.dataset.checked = String(item.checked)
    if (item.type === "number") element.dataset.number = String(numberFor(doc, index))
    renderRuns(element, item.segments)
    // An empty line needs something to hold the caret and its height.
    if (!lineText(item)) {
      const filler = document.createElement("br")
      filler.dataset.filler = ""
      element.append(filler)
    }
    if (linksFocusable) {
      for (const link of element.querySelectorAll<HTMLElement>(".rt-link")) {
        link.tabIndex = 0
        link.setAttribute("role", "link")
      }
    }
    return element
  })
  root.replaceChildren(...lines)
}

/** Read each line's runs back after the browser has edited them itself (IME composition). */
export function readDoc(root: HTMLElement, previous: Doc): Doc {
  const elements = [...root.querySelectorAll<HTMLElement>(":scope > [data-line]")]
  if (elements.length !== previous.length) return previous
  return previous.map((item, index) => ({ ...item, segments: readRuns(elements[index], item.segments) }))
}

function lineElement(root: HTMLElement, index: number): HTMLElement | null {
  return root.querySelector<HTMLElement>(`:scope > [data-line="${index}"]`)
}

/** The flat offset of a DOM position inside the editable element. */
export function docOffsetOf(root: HTMLElement, doc: Doc, node: Node, offset: number): number {
  const starts = lineStarts(doc)
  if (node === root) {
    // Between lines: `offset` counts child elements.
    if (offset >= doc.length) return starts[doc.length - 1] + lineText(doc[doc.length - 1]).length
    return starts[offset] ?? 0
  }
  const element = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-line]")
  if (!element || !root.contains(element)) return 0
  const index = Number(element.dataset.line)
  const range = document.createRange()
  range.selectNodeContents(element)
  try {
    range.setEnd(node, offset)
  } catch {
    return starts[index] ?? 0
  }
  return (starts[index] ?? 0) + Math.min(range.toString().length, lineText(doc[index]).length)
}

/** The current selection as flat offsets, or null if it isn't inside the element. */
export function readDocSelection(root: HTMLElement, doc: Doc): Offsets | null {
  const selection = root.ownerDocument.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null
  return {
    start: docOffsetOf(root, doc, range.startContainer, range.startOffset),
    end: docOffsetOf(root, doc, range.endContainer, range.endOffset),
  }
}

function positionAt(root: HTMLElement, doc: Doc, flat: number): { node: Node; offset: number } {
  const starts = lineStarts(doc)
  let index = doc.length - 1
  while (index > 0 && starts[index] > flat) index -= 1
  const element = lineElement(root, index)
  if (!element) return { node: root, offset: 0 }
  let remaining = Math.max(0, flat - starts[index])
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  let last: Text | null = null
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (remaining <= node.length) return { node, offset: remaining }
    remaining -= node.length
    last = node
  }
  return last ? { node: last, offset: last.length } : { node: element, offset: 0 }
}

/** Select flat [start, end). */
export function writeDocSelection(root: HTMLElement, doc: Doc, { start, end }: Offsets): void {
  const selection = root.ownerDocument.getSelection()
  if (!selection) return
  const from = positionAt(root, doc, start)
  const to = positionAt(root, doc, end)
  const range = document.createRange()
  range.setStart(from.node, from.offset)
  range.setEnd(to.node, to.offset)
  selection.removeAllRanges()
  selection.addRange(range)
}
