/**
 * Pictures for posts. A custom page can't upload a file, so the page sends
 * the picture here as JSON and the worker puts it into Notion. This file is
 * the part with no Notion in it: reading what was sent and deciding whether
 * to take it.
 */

/** The files column the picture is added to. THE ORIGINAL AUTHOR'S: use your own publishing database's. */
export const MEDIA_PROPERTY = "Post's Media"

/** The largest picture taken, once decoded. Notion's single-part upload stops at 20 MB. */
export const MAX_BYTES = 15 * 1024 * 1024

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp" }

export type Upload = { pageId: string; name: string; type: string; bytes: Uint8Array }
export type Parsed = { ok: true; upload: Upload } | { ok: false; reason: string }

const PAGE_ID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i

/** A file name with nothing in it that a path or a header could trip on, ending as its type says. */
export function safeName(name: string, type: string): string {
  const extension = TYPES[type] ?? "bin"
  const stem = name.replace(/\.[^.]*$/, "").replace(/[^\w -]+/g, "").trim().slice(0, 80) || "picture"
  return `${stem}.${extension}`
}

/** How many bytes a base64 string decodes to, without decoding it. */
export function decodedLength(data: string): number {
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0
  return Math.floor((data.length * 3) / 4) - padding
}

/** Read what the page sent: `{ pageId, name, type, data }`, where data is the picture in base64. */
export function parseUpload(rawBody: string, decode: (data: string) => Uint8Array): Parsed {
  let sent: unknown
  try {
    sent = JSON.parse(rawBody)
  } catch {
    return { ok: false, reason: "The request wasn't JSON." }
  }
  const { pageId, name, type, data } = (sent ?? {}) as Record<string, unknown>
  if (typeof pageId !== "string" || !PAGE_ID.test(pageId)) return { ok: false, reason: "No post was named." }
  if (typeof type !== "string" || !(type in TYPES)) return { ok: false, reason: "Only JPEG, PNG, GIF and WebP pictures are taken." }
  if (typeof data !== "string" || data.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return { ok: false, reason: "No picture was sent." }
  if (decodedLength(data) > MAX_BYTES) return { ok: false, reason: "The picture is too large." }
  return { ok: true, upload: { pageId, name: safeName(typeof name === "string" ? name : "", type), type, bytes: decode(data) } }
}
