/**
 * Copy text to the clipboard. Returns false when the sandbox refuses, so the
 * block can show the text for copying by hand instead.
 *
 * Whether a custom block may write to the clipboard isn't documented, so this
 * never assumes it can. It deliberately doesn't fall back to
 * `document.execCommand("copy")`: the house text editor bans execCommand, and
 * a visible select-and-copy field is clearer than a silent hack.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
