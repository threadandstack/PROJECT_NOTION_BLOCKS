import type { NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useEffect, useMemo, useRef, useState } from "react"
import { CloseIcon, OutIcon } from "./icons"
import type { Post, PublishAction } from "./posts"
import { blockers, confirmLine, fromLocalInput, isEditable, NEW_STATUS, postName, PUBLISH_ACTIONS, toLocalInput, whenText } from "./posts"
import { PostPreview } from "./Previews"
import type { Row } from "./rows"
import { addRow, openLink } from "./rows"

/**
 * The writing screen: the words on the left, and on the right how they will
 * look on each channel chosen. It saves as you write. Sending is two presses:
 * one to choose how, one to confirm, because the second one is real.
 */

type Draft = { title: string; copy: string; firstComment: string; channels: string[]; publishAt: string }

const draftOf = (post: Post<Row> | undefined): Draft => ({
  title: post?.title ?? "",
  copy: post?.copy ?? "",
  firstComment: post?.firstComment ?? "",
  channels: post?.channels ?? [],
  publishAt: toLocalInput(post?.publishAt),
})

const same = (a: Draft, b: Draft) =>
  a.title === b.title && a.copy === b.copy && a.firstComment === b.firstComment && a.publishAt === b.publishAt && a.channels.join("|") === b.channels.join("|")

const plain = (value: string) => (value ? [{ plainText: value }] : [])

/** The draft as property writes. A post with no name is named after its first words. */
function writes(draft: Draft, kind: StatusKind, status?: string): NotionPagePropertyWrites {
  const instant = fromLocalInput(draft.publishAt)
  return {
    title: { type: "title", title: plain(draft.title.trim() || postName({ title: "", copy: draft.copy })) },
    copy: { type: "rich_text", richText: plain(draft.copy) },
    firstComment: { type: "rich_text", richText: plain(draft.firstComment) },
    channels: { type: "multi_select", multiSelect: draft.channels.map((name) => ({ name })) },
    publishAt: { type: "date", date: instant ? { start: instant } : null },
    ...(status ? { status: kind === "status" ? { type: "status", status: { name: status } } : { type: "select", select: { name: status } } } : {}),
  }
}

/** Whether the Status column is a select or a status: they are written differently. */
export type StatusKind = "select" | "status"

type Saving = "saved" | "waiting" | "saving" | "failed"

export function Composer({
  post,
  channels,
  statusKind,
  now,
  onCreated,
  onClose,
  onNotice,
}: {
  /** The post being written, or nothing for one not yet made. */
  post: Post<Row> | undefined
  /** Every channel the database offers. */
  channels: readonly string[]
  statusKind: StatusKind
  now: Date
  /** A new post was made: the page should follow it by id from here on. */
  onCreated: (id: string) => void
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(post))
  const [saved, setSaved] = useState<Draft>(() => draftOf(post))
  const [state, setState] = useState<Saving>("saved")
  const [asking, setAsking] = useState<PublishAction | null>(null)
  const [sending, setSending] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const creating = useRef(false)
  const madeId = useRef<string | null>(post?.id ?? null)
  const pane = useRef<HTMLDivElement>(null)

  const editable = post ? isEditable(post) : true
  const dirty = !same(draft, saved)

  // The row arrives a moment after a new post is made; follow it once it does.
  const row = post?.row

  /** Write the draft down. Makes the post first if it doesn't exist yet. */
  const save = async (next: Draft, status?: string): Promise<boolean> => {
    setState("saving")
    if (!madeId.current) {
      if (creating.current) return false
      creating.current = true
      const made = await addRow("posts", writes(next, statusKind, status ?? NEW_STATUS))
      creating.current = false
      if (made.status === "error") {
        setState("failed")
        onNotice(`Couldn't make the post. ${made.error.message}`)
        return false
      }
      madeId.current = made.id
      onCreated(made.id)
    } else {
      if (!row) {
        // Made, but Notion hasn't handed the row back yet. The effect below tries again when it has.
        setState("waiting")
        return false
      }
      const result = await row.update({ properties: writes(next, statusKind, status) })
      if (result.status === "error") {
        setState("failed")
        onNotice(`Couldn't save. ${result.error.message}`)
        return false
      }
    }
    setSaved(next)
    setState("saved")
    return true
  }

  // Save a little after the last keystroke, so a sentence is one write, not fifty.
  const latest = useRef({ draft, save })
  latest.current = { draft, save }
  useEffect(() => {
    if (!dirty || !editable || sending) return
    // Nothing worth keeping yet: don't make an empty post.
    if (!madeId.current && !draft.copy.trim() && !draft.title.trim()) return
    setState((current) => (current === "saving" ? current : "waiting"))
    const timer = setTimeout(() => void latest.current.save(latest.current.draft), 900)
    return () => clearTimeout(timer)
  }, [draft, dirty, editable, sending, row])

  useEffect(() => {
    pane.current?.focus()
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      if (asking) setAsking(null)
      else onClose()
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [asking, onClose])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setAsking(null)
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const toggle = (channel: string) =>
    set("channels", draft.channels.includes(channel) ? draft.channels.filter((name) => name !== channel) : [...draft.channels, channel])

  const hasMedia = (post?.mediaCount ?? 0) > 0
  const nowIso = now.toISOString()
  const check = (action: PublishAction) =>
    blockers(action, { copy: draft.copy, channels: draft.channels, publishAt: fromLocalInput(draft.publishAt), hasMedia }, nowIso)

  const send = async (action: PublishAction) => {
    setSending(true)
    const done = await save(draft, action.status)
    setSending(false)
    if (!done) {
      if (madeId.current && !row) onNotice("Still making the post. Try again in a moment.")
      return
    }
    onNotice(`${action.label}: handed over. It moves to the queue once the worker picks it up.`)
    onClose()
  }

  const close = () => {
    // Don't lose the last few words to the save delay.
    if (dirty && editable && (madeId.current || draft.copy.trim())) void save(draft)
    onClose()
  }

  // One preview at a time on a narrow screen; all of them side by side where there's room.
  const active = shown && draft.channels.includes(shown) ? shown : (draft.channels[0] ?? null)
  const status = useMemo(() => {
    if (!editable) return ""
    if (state === "saving") return "Saving…"
    if (state === "waiting" && dirty) return "Unsaved"
    if (state === "failed") return "Not saved"
    return madeId.current ? "Saved" : ""
  }, [state, dirty, editable])

  return (
    <div className="reader-veil" onPointerDown={(event) => event.target === event.currentTarget && close()}>
      <div className="composer" role="dialog" aria-modal="true" aria-label="Write a post" tabIndex={-1} ref={pane}>
        <button type="button" className="reader-close" onClick={close} aria-label="Close">
          <CloseIcon />
        </button>

        <section className="composer-write">
          <div className="composer-heading">
            <input
              className="composer-title"
              value={draft.title}
              onChange={(event) => set("title", event.target.value)}
              placeholder={postName({ title: "", copy: draft.copy }) === "Untitled post" ? "Name this post" : postName({ title: "", copy: draft.copy })}
              aria-label="The post's name, which only you see"
              disabled={!editable}
            />
            <span className="composer-state" aria-live="polite">
              {post && !editable ? post.status : status}
            </span>
          </div>

          <textarea
            className="composer-copy"
            value={draft.copy}
            onChange={(event) => set("copy", event.target.value)}
            placeholder="Write the post."
            aria-label="The post's words"
            disabled={!editable}
          />
          {post && !post.copy && editable && !draft.copy && (
            <p className="composer-hint">
              If this post's words are in its Notion page instead, this screen can't read them. Words written here are used in their place.
            </p>
          )}

          <label className="composer-label" htmlFor="composer-comment">
            First comment
          </label>
          <textarea
            id="composer-comment"
            className="composer-comment"
            value={draft.firstComment}
            onChange={(event) => set("firstComment", event.target.value)}
            placeholder="A link or a follow-up, posted underneath."
            disabled={!editable}
          />

          <span className="composer-label">Channels</span>
          <div className="composer-channels" role="group" aria-label="Channels">
            {channels.length === 0 && <span className="composer-hint">No channels found in the database.</span>}
            {channels.map((channel) => {
              const on = draft.channels.includes(channel)
              return (
                <button
                  key={channel}
                  type="button"
                  className={on ? "chip is-on" : "chip is-empty"}
                  aria-pressed={on}
                  onClick={() => toggle(channel)}
                  disabled={!editable}
                >
                  {channel}
                </button>
              )
            })}
          </div>

          <label className="composer-label" htmlFor="composer-when">
            Time
          </label>
          <div className="composer-when">
            <input
              id="composer-when"
              type="datetime-local"
              className="chip composer-time"
              value={draft.publishAt}
              onChange={(event) => set("publishAt", event.target.value)}
              disabled={!editable}
            />
            {draft.publishAt && editable && (
              <button type="button" className="composer-clear" onClick={() => set("publishAt", "")}>
                Clear
              </button>
            )}
            <span className="composer-hint">Only used by Schedule. {post?.mediaCount ? "" : "Pictures are added in Notion."}</span>
          </div>

          {post?.note && <p className="composer-note">{post.note}</p>}

          <div className="composer-actions">
            {editable && !asking && (
              <>
                {PUBLISH_ACTIONS.map((action, index) => {
                  const reasons = check(action)
                  return (
                    <button
                      key={action.status}
                      type="button"
                      className={index === 0 ? "reader-action is-primary" : "reader-action"}
                      onClick={() => setAsking(action)}
                      disabled={reasons.length > 0 || sending}
                      title={reasons[0]}
                    >
                      {action.label}
                    </button>
                  )
                })}
              </>
            )}
            {editable && asking && (
              <div className="composer-confirm" role="alertdialog" aria-label="Confirm">
                <p>{confirmLine(asking, draft.channels.length)}</p>
                {asking.needsTime && <p className="composer-hint">{whenText(fromLocalInput(draft.publishAt), now)}</p>}
                <div className="composer-confirm-buttons">
                  <button type="button" className="reader-action is-primary" onClick={() => void send(asking)} disabled={sending}>
                    {sending ? "Sending…" : `Yes, ${asking.label.toLowerCase()}`}
                  </button>
                  <button type="button" className="reader-action" onClick={() => setAsking(null)} disabled={sending}>
                    Not yet
                  </button>
                </div>
              </div>
            )}
            {!editable && post && (
              <p className="composer-hint">
                {post.publishAt ? `${post.status}: ${whenText(post.publishAt, now)}. ` : `${post.status}. `}
                It has gone to the publishing worker, so it is changed in Notion or Buffer from here.
              </p>
            )}
          </div>
          {editable && !asking && (
            <p className="composer-hint composer-why">
              {check(PUBLISH_ACTIONS[0])[0] ?? (check(PUBLISH_ACTIONS[1]).find((reason) => reason.startsWith("Set a time")) ? "Set a time to schedule it." : "")}
            </p>
          )}

          <div className="composer-foot">
            {row && (
              <button type="button" className="composer-link" onClick={() => void row.open()}>
                Open in Notion <OutIcon />
              </button>
            )}
            {post?.postUrl && (
              <button type="button" className="composer-link" onClick={() => void openLink(post.postUrl as string)}>
                See the post <OutIcon />
              </button>
            )}
          </div>
        </section>

        <section className="composer-looks" aria-label="How it will look">
          <h2 className="composer-label composer-looks-heading">How it will look</h2>
          {draft.channels.length === 0 ? (
            <p className="composer-quiet">Choose a channel to see how the post will look there.</p>
          ) : (
            <>
              {draft.channels.length > 1 && (
                <div className="composer-tabs" role="tablist">
                  {draft.channels.map((channel) => (
                    <button
                      key={channel}
                      type="button"
                      role="tab"
                      aria-selected={channel === active}
                      className={channel === active ? "composer-tab is-on" : "composer-tab"}
                      onClick={() => setShown(channel)}
                    >
                      {channel.replace(/\([^)]*\)/, "").trim()}
                    </button>
                  ))}
                </div>
              )}
              <div className="composer-previews">
                {draft.channels.map((channel) => (
                  <div key={channel} className={channel === active ? "composer-preview is-active" : "composer-preview"}>
                    <PostPreview channel={channel} copy={draft.copy} firstComment={draft.firstComment} media={post?.media} mediaCount={post?.mediaCount ?? 0} />
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
