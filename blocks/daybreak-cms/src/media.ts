/**
 * Getting a picture from this page into a post. A custom page can't upload a
 * file, so the picture is sent to a webhook on the worker, which puts it into
 * Notion (see src/media-upload.ts at the top of the repository).
 *
 * The webhook takes a little under 800 KB a request, and a picture grows by a
 * third when it is written as text, so a picture is made to fit in 540 KB
 * before it goes: shrunk, and saved as a JPEG.
 */

/**
 * Where pictures are sent. Set at build time and kept out of the repository:
 * put `VITE_MEDIA_WEBHOOK_URL=…` in `blocks/daybreak-cms/.env.local`. With
 * nothing set, the page offers no upload and pictures are added in Notion.
 */
export const MEDIA_WEBHOOK_URL: string = (import.meta.env?.VITE_MEDIA_WEBHOOK_URL as string | undefined) ?? ""

/** The most a picture may weigh when it is sent. */
export const SEND_LIMIT = 540 * 1024

/** Kinds sent as they are when they already fit. Anything else is redrawn as a JPEG. */
const AS_IS = ["image/jpeg", "image/png", "image/webp", "image/gif"]

/** The longest side tried, largest first, then how hard the JPEG is squeezed at each. */
export const SIDES = [2048, 1600, 1280, 1024, 800]
export const QUALITIES = [0.86, 0.76, 0.66]

/** The size a picture is drawn at so its longest side is no more than `side`. Never enlarges. */
export function fitWithin(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Whether a file can go as it is. */
export function goesAsIs(type: string, size: number): boolean {
  return AS_IS.includes(type) && size <= SEND_LIMIT
}

export function toBase64(bytes: Uint8Array): string {
  let text = ""
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text)
}

export type Ready = { ok: true; name: string; type: string; bytes: Uint8Array } | { ok: false; reason: string }

/** Make a chosen file small enough to send. Runs in the browser. */
export async function prepare(file: File): Promise<Ready> {
  if (!file.type.startsWith("image/")) return { ok: false, reason: "Only pictures can be added here." }
  if (goesAsIs(file.type, file.size)) return { ok: true, name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) }
  // Redrawing a GIF would keep only its first frame.
  if (file.type === "image/gif") return { ok: false, reason: "That GIF is too large to add from here. Add it in Notion." }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return { ok: false, reason: "That picture couldn't be read." }
  }
  try {
    for (const side of SIDES) {
      const { width, height } = fitWithin(bitmap.width, bitmap.height, side)
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const pen = canvas.getContext("2d")
      if (!pen) return { ok: false, reason: "That picture couldn't be read." }
      // A JPEG has no see-through: put white behind it, not black.
      pen.fillStyle = "#fff"
      pen.fillRect(0, 0, width, height)
      pen.drawImage(bitmap, 0, 0, width, height)
      for (const quality of QUALITIES) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
        if (blob && blob.size <= SEND_LIMIT) return { ok: true, name: file.name, type: "image/jpeg", bytes: new Uint8Array(await blob.arrayBuffer()) }
      }
    }
  } finally {
    bitmap.close()
  }
  return { ok: false, reason: "That picture couldn't be made small enough. Add it in Notion." }
}

/**
 * Send a picture for a post. The webhook can't tell this page how it went
 * (the reply is closed to it), so success shows only when the picture turns
 * up on the post a few seconds later.
 */
export async function sendPicture(pageId: string, picture: { name: string; type: string; bytes: Uint8Array }): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!MEDIA_WEBHOOK_URL) return { ok: false, reason: "Pictures can't be sent from this page yet." }
  try {
    await fetch(MEDIA_WEBHOOK_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ pageId, name: picture.name, type: picture.type, data: toBase64(picture.bytes) }),
    })
    return { ok: true }
  } catch {
    return { ok: false, reason: "The picture couldn't be sent." }
  }
}
