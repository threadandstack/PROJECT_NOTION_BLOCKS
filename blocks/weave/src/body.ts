/**
 * Asking the worker to carry a piece's writing between its draft column and
 * its page body. A custom page can't reach a page's body itself. The webhook
 * can't tell this page how it went (the reply is closed to it), so the page
 * only knows the request left.
 */
export async function ask(webhook: string, pageId: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!webhook) return { ok: false, reason: "This isn't switched on for this page yet." }
  try {
    await fetch(webhook, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ pageId }),
    })
    return { ok: true }
  } catch {
    return { ok: false, reason: "The request couldn't be sent." }
  }
}
