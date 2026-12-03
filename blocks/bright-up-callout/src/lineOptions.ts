import type { LineType } from "./doc.ts"

/** The line types the card offers, named and ordered as in Notion's "Turn into" and / menus. */
export const LINE_OPTIONS: { type: LineType; label: string; hint: string; keywords: string[] }[] = [
  { type: "p", label: "Text", hint: "", keywords: ["text", "paragraph", "plain"] },
  { type: "h1", label: "Heading 1", hint: "#", keywords: ["heading 1", "h1", "title", "big"] },
  { type: "h2", label: "Heading 2", hint: "##", keywords: ["heading 2", "h2", "subtitle", "medium"] },
  { type: "h3", label: "Heading 3", hint: "###", keywords: ["heading 3", "h3", "small"] },
  { type: "bullet", label: "Bulleted list", hint: "-", keywords: ["bulleted list", "bullet", "unordered", "ul", "list"] },
  { type: "number", label: "Numbered list", hint: "1.", keywords: ["numbered list", "number", "ordered", "ol", "list"] },
  { type: "todo", label: "To-do list", hint: "[]", keywords: ["to-do list", "todo", "checkbox", "task", "check"] },
]

export function labelFor(type: LineType | null): string {
  return LINE_OPTIONS.find((option) => option.type === type)?.label ?? "Mixed"
}

/** Options whose name or keywords start with what's been typed after the slash, as Notion matches. */
export function matchOptions(query: string) {
  const typed = query.trim().toLowerCase()
  if (!typed) return LINE_OPTIONS
  return LINE_OPTIONS.filter(
    (option) =>
      option.label.toLowerCase().includes(typed) ||
      option.keywords.some((keyword) => keyword.startsWith(typed) || keyword.replace(/[\s-]/g, "").startsWith(typed.replace(/[\s-]/g, "")))
  )
}
