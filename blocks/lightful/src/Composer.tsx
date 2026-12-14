import type { NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import type { Seed } from "./Dashboard"
import { useEffect, useMemo, useRef, useState } from "react"
import { OutIcon, PlusIcon } from "./icons"
import type { Post, PublishAction } from "./posts"
import { blockers, confirmLine, fromLocalInput, isEditable, NEW_STATUS, postName, PUBLISH_ACTIONS, toLocalInput, whenText } from "./posts"
import { PostPreview } from "./Previews"
import type { Row } from "./rows"
import { MEDIA_WEBHOOK } from "./config"
import { prepare, sendPicture } from "./media"
import { addRow, openLink } from "./rows"

/**
 * The writing surface, which is the page itself: the words on the left, and
 * on the right how they will look on each channel chosen. It saves as you
 * write. Sending is two presses: one to choose how, one to confirm, because
 * the second one is real.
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
  seed,
}: {
  /** The post being written, or nothing for one not yet made. */
  post: Post<Row> | undefined
  /** What a new post starts from: a post used again, or a day chosen on the calendar. */
  seed?: Seed
  /** Every channel the database offers. */
  channels: readonly string[]
  statusKind: StatusKind
  now: Date
  /** A new post was made: the page should follow it by id from here on. */
  onCreated: (id: string) => void
  onClose: () => void
  onNotice: (message: string) => void
}) {
  const [draft, setDraft] = useState<Draft>(() => (post || !seed ? draftOf(post) : { ...draftOf(undefined), copy: seed.copy, channels: seed.channels.filter((name) => channels.includes(name)), firstComment: seed.firstComment, publishAt: seed.publishAt ?? "" }))
  const [saved, setSaved] = useState<Draft>(() => draftOf(post))
  const [state, setState] = useState<Saving>("saved")
  const [asking, setAsking] = useState<PublishAction | null>(null)
  const [sending, setSending] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const creating = useRef(false)
  const madeId = useRef<string | null>(post?.id ?? null)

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
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && asking) setAsking(null)
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [asking])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setAsking(null)
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const toggle = (channel: string) =>
    set("channels", draft.channels.includes(channel) ? draft.channels.filter((name) => name !== channel) : [...draft.channels, channel])

  const mediaCount = post?.mediaCount ?? 0
  const hasMedia = mediaCount > 0

  // Pictures on their way: how many the post had when the last one was sent, so its arrival can be seen.
  const [pictures, setPictures] = useState<{ state: "idle" | "preparing" | "sending"; before: number }>({ state: "idle", before: 0 })
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const canAdd = MEDIA_WEBHOOK !== "" && editable

  const addPicture = async (file: File) => {
    if (!canAdd || pictures.state !== "idle") return
    setPictures({ state: "preparing", before: mediaCount })
    const ready = await prepare(file)
    if (!ready.ok) {
      setPictures({ state: "idle", before: 0 })
      onNotice(ready.reason)
      return
    }
    // A picture needs a post to belong to: make it now if these are its first moments.
    if (!madeId.current && !(await save(latest.current.draft))) {
      setPictures({ state: "idle", before: 0 })
      return
    }
    const sent = await sendPicture(MEDIA_WEBHOOK, madeId.current as string, ready)
    if (!sent.ok) {
      setPictures({ state: "idle", before: 0 })
      onNotice(sent.reason)
      return
    }
    setPictures({ state: "sending", before: mediaCount })
  }

  // The picture has arrived when the post has more than it had. Give up waiting after a while.
  useEffect(() => {
    if (pictures.state !== "sending") return
    if (mediaCount > pictures.before) {
      setPictures({ state: "idle", before: 0 })
      return
    }
    const timer = setTimeout(() => {
      setPictures({ state: "idle", before: 0 })
      onNotice("The picture hasn't turned up. Check the post in Notion before trying again.")
    }, 45000)
    return () => clearTimeout(timer)
  }, [pictures, mediaCount])

  // What every post needs stays in view: its words and where it goes. The rest opens on request,
  // one press each, and anything that already holds something is shown without being asked.
  const [open, setOpen] = useState({ comment: false, pictures: false, time: false })
  const showComment = open.comment || draft.firstComment !== ""
  const showPictures = open.pictures || mediaCount > 0 || pictures.state !== "idle"
  const showTime = open.time || draft.publishAt !== ""

  const firstImage = (files: FileList | null | undefined) => Array.from(files ?? []).find((file) => file.type.startsWith("image/"))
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

  // Leaving for another post: don't lose the last few words to the save delay.
  const leaving = useRef({ draft, dirty, editable })
  leaving.current = { draft, dirty, editable }
  useEffect(
    () => () => {
      const last = leaving.current
      if (last.dirty && last.editable && (madeId.current || last.draft.copy.trim())) void latest.current.save(last.draft)
    },
    []
  )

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
    <div className="composer">

        <section
          className={over ? "composer-write is-over" : "composer-write"}
          onDragOver={(event) => {
            if (!canAdd || !event.dataTransfer.types.includes("Files")) return
            event.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            setOver(false)
            const file = firstImage(event.dataTransfer.files)
            if (!canAdd || !file) return
            event.preventDefault()
            void addPicture(file)
          }}
          onPaste={(event) => {
            const file = firstImage(event.clipboardData.files)
            if (!canAdd || !file) return
            event.preventDefault()
            void addPicture(file)
          }}
        >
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
              {post && !editable ? (
                post.status
              ) : state === "failed" ? (
                // What was typed is still here; only the write to Notion failed.
                <button type="button" className="empty-step composer-retry" onClick={() => void save(draft)}>
                  Not saved. Try again
                </button>
              ) : (
                status
              )}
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

          {showComment && (
            <>
              <label className="composer-label" htmlFor="composer-comment">
                First comment
              </label>
              <textarea
                id="composer-comment"
                className="composer-comment"
                value={draft.firstComment}
                onChange={(event) => set("firstComment", event.target.value)}
                placeholder="A link or a follow-up, posted underneath."
                autoFocus={open.comment && !draft.firstComment}
                disabled={!editable}
              />
            </>
          )}

          {canAdd && (
            <input
              ref={picker}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = firstImage(event.target.files)
                event.target.value = ""
                if (file) void addPicture(file)
              }}
            />
          )}
          {canAdd && showPictures && (
            <>
              <span className="composer-label">Pictures</span>
              <div className="composer-pictures">
                <button type="button" className="chip is-empty composer-add" onClick={() => picker.current?.click()} disabled={pictures.state !== "idle"}>
                  <PlusIcon /> {pictures.state === "preparing" ? "Getting it ready…" : pictures.state === "sending" ? "Sending…" : "Add a picture"}
                </button>
                <span className="composer-hint" aria-live="polite">
                  {pictures.state === "sending"
                    ? "It appears in the preview once Notion has it."
                    : mediaCount > 0
                      ? `${mediaCount} on this post. Drop or paste another.`
                      : "Drop or paste one here too."}
                </span>
              </div>
            </>
          )}

          {showTime && (
            <>
              <label className="composer-label" htmlFor="composer-when">
                Time
              </label>
              <div className="composer-when">
                <input
                  id="composer-when"
                  type="datetime-local"
                  className="chip composer-time"
                autoFocus={open.time && !draft.publishAt}
                  value={draft.publishAt}
                  onChange={(event) => set("publishAt", event.target.value)}
                  disabled={!editable}
                />
                {draft.publishAt && editable && (
                  <button type="button" className="composer-clear" onClick={() => set("publishAt", "")}>
                    Clear
                  </button>
                )}
                {!(post?.mediaCount || canAdd) && <span className="composer-hint">Pictures are added in Notion.</span>}
              </div>
            </>
          )}

          {editable && (!showComment || (canAdd && !showPictures) || !showTime) && (
            <div className="composer-more" role="group" aria-label="Add to this post">
              {!showComment && (
                <button type="button" className="chip is-empty" onClick={() => setOpen((now) => ({ ...now, comment: true }))}>
                  <PlusIcon /> First comment
                </button>
              )}
              {canAdd && !showPictures && (
                <button
                  type="button"
                  className="chip is-empty"
                  onClick={() => {
                    setOpen((now) => ({ ...now, pictures: true }))
                    picker.current?.click()
                  }}
                >
                  <PlusIcon /> Picture
                </button>
              )}
              {!showTime && (
                <button type="button" className="chip is-empty" onClick={() => setOpen((now) => ({ ...now, time: true }))}>
                  <PlusIcon /> Time
                </button>
              )}
            </div>
          )}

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
  )
}
