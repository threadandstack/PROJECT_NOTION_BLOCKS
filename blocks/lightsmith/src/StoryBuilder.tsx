import { useEffect, useMemo, useRef, useState } from "react"
import { ChevronIcon, NetworkIcons, PlusIcon, SectionIcon } from "./icons"
import { pickPost } from "./picks"
import type { Post } from "./posts"
import { postName, STATUS_PUBLISHED, whenText } from "./posts"
import type { Row } from "./rows"
import type { StoryWrite } from "./story"
import { arrange, disbandWrites, freshName, inSavedOrder, looseOf, membersOf, moveCampaign, renamedIn, renameWrites, sameName, storiesOf, takeOut, withWrites } from "./story"

/**
 * Story Builder: posts gathered into campaigns and put in the order they are
 * meant to be read. A campaign is a block; each post in it is a slot. Slots
 * drag to their place, within a block or across to another, and the empty
 * slot at the end of a block takes a post and is the way to add one. Blocks
 * drag too, to be put side by side and compared.
 *
 * Everything a drag does, a button does as well: the small buttons under a
 * slot, the empty slot's list, and a block's menu.
 *
 * Nothing here sends a post, changes its status or deletes it. It only
 * changes which campaign a post belongs to and its number in it. The order of
 * the blocks, and which are folded, are kept in this browser and not in
 * Notion.
 */

type Card = Post<Row>

/** Where a dragged post would land: this campaign, before the post at this index. */
type Drop = { campaign: string; index: number }

type MenuItem = { label: string; onPick: () => void; disabled?: boolean }
type OpenMenu = { x: number; y: number; label: string; items: MenuItem[] }

/** The page's first name. What was saved under it is still read, so the rename loses nothing. */
const OLD_KEYS = "lightful."
const ORDER_KEY = "lightsmith.story.order"
const FOLDED_KEY = "lightsmith.story.folded"
/** The loose posts' block, in the folded list. No campaign can have this name: names are trimmed. */
const LOOSE = " loose"

/** Storage may be closed to the page; then the order lasts until the page is reloaded. */
function readNames(key: string): string[] {
  try {
    const kept = localStorage.getItem(key) ?? localStorage.getItem(key.replace("lightsmith.", OLD_KEYS))
    const saved: unknown = JSON.parse(kept ?? "[]")
    return Array.isArray(saved) ? saved.filter((name): name is string => typeof name === "string") : []
  } catch {
    return []
  }
}

function writeNames(key: string, names: readonly string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(names))
  } catch {
    // Kept in memory only.
  }
}

function noteFor(post: Card, now: Date): string {
  if (post.status === STATUS_PUBLISHED) return ["Went out", whenText(post.sentAt, now)].filter(Boolean).join(" ")
  return [post.status, whenText(post.publishAt, now)].filter(Boolean).join(" · ")
}

function GripIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="currentColor">
      <circle cx="5.5" cy="3.5" r="1.3" />
      <circle cx="10.5" cy="3.5" r="1.3" />
      <circle cx="5.5" cy="8" r="1.3" />
      <circle cx="10.5" cy="8" r="1.3" />
      <circle cx="5.5" cy="12.5" r="1.3" />
      <circle cx="10.5" cy="12.5" r="1.3" />
    </svg>
  )
}

function DotsIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="currentColor">
      <circle cx="3.5" cy="8" r="1.4" />
      <circle cx="8" cy="8" r="1.4" />
      <circle cx="12.5" cy="8" r="1.4" />
    </svg>
  )
}

/** A short list of things to do, opened from a button or a right-click, and closed by a press elsewhere or Escape. */
function Menu({ menu, onClose }: { menu: OpenMenu; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  // The latest way to close, so the listeners below are set once and the focus isn't taken again on every render.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const onClose = () => close.current()
    list.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus()
    const away = (event: PointerEvent) => {
      if (!list.current?.contains(event.target as Node)) onClose()
    }
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
      event.preventDefault()
      const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])]
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
      buttons[(at + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length]?.focus()
    }
    document.addEventListener("pointerdown", away, true)
    document.addEventListener("keydown", keys, true)
    return () => {
      document.removeEventListener("pointerdown", away, true)
      document.removeEventListener("keydown", keys, true)
    }
  }, [])
  // Kept on screen: a menu opened near an edge opens back into the page.
  const left = Math.max(8, Math.min(menu.x, window.innerWidth - 232))
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - menu.items.length * 34 - 20))
  return (
    <div ref={list} className="story-menu" role="menu" aria-label={menu.label} style={{ left, top }} data-no-pick>
      {menu.items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className="story-menu-item"
          disabled={item.disabled}
          onClick={() => {
            onClose()
            item.onPick()
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

export function StoryBuilder({
  posts,
  now,
  quiet,
  onOpen,
  onSave,
  onNotice,
}: {
  posts: readonly Card[]
  now: Date
  /** Said in place of the blocks while the posts are on their way, or can't be reached. */
  quiet: string | null
  onOpen: (post: Card) => void
  /**
   * Save one post's campaign and number. Resolves true once Notion has taken
   * it, or with Notion's reason if it didn't. `silent` leaves saying so to
   * this view, which knows what was being attempted.
   */
  onSave: (post: Card, write: StoryWrite, silent?: boolean) => Promise<true | string>
  onNotice: (text: string) => void
}) {
  // What has been asked for but Notion hasn't sent back yet, so a post stays where it was dropped.
  const [pending, setPending] = useState<Record<string, StoryWrite>>({})
  const live = useMemo(() => withWrites(posts, pending), [posts, pending])
  // Campaigns that have a name and no post yet. They exist only on this page until a post is in them.
  const [named, setNamed] = useState<string[]>([])
  const [order, setOrder] = useState<string[]>(() => readNames(ORDER_KEY))
  const [folded, setFolded] = useState<string[]>(() => readNames(FOLDED_KEY))
  const stories = useMemo(() => inSavedOrder(storiesOf(live, named), order), [live, named, order])
  const names = stories.map((story) => story.name)
  const loose = useMemo(() => looseOf(live).filter((post) => post.status !== STATUS_PUBLISHED), [live])

  const keepOrder = (next: string[]) => {
    setOrder(next)
    writeNames(ORDER_KEY, next)
  }
  const keepFolded = (next: string[]) => {
    setFolded(next)
    writeNames(FOLDED_KEY, next)
  }
  const fold = (name: string) => keepFolded(folded.includes(name) ? folded.filter((other) => other !== name) : [...folded, name])

  // What is in the hand is kept in a ref as well as in state: the first dragover can
  // arrive before the page has drawn again, and it must already know a drag is on.
  const [dragging, setDraggingState] = useState<string | null>(null)
  const held = useRef<{ post: string | null; block: string | null }>({ post: null, block: null })
  const setDragging = (id: string | null) => {
    held.current.post = id
    setDraggingState(id)
  }
  const [drop, setDrop] = useState<Drop | null>(null)
  // A block being dragged to a new place among the blocks, and the block it would land beside.
  const [lifted, setLiftedState] = useState<string | null>(null)
  const setLifted = (name: string | null) => {
    held.current.block = name
    setLiftedState(name)
  }
  const [beside, setBeside] = useState<{ name: string; after: boolean } | null>(null)
  const [menu, setMenu] = useState<OpenMenu | null>(null)

  /** Send writes to Notion, showing them at once. A write that fails is let go of, so its post goes back to where Notion has it. */
  const send = (writes: StoryWrite[], silent = false): Promise<{ write: StoryWrite; saved: true | string }[]> => {
    setPending((current) => ({ ...current, ...Object.fromEntries(writes.map((write) => [write.id, write])) }))
    return Promise.all(
      writes.map(async (write) => {
        const post = posts.find((candidate) => candidate.id === write.id)
        const saved = post ? await onSave(post, write, silent).catch((thrown: unknown) => (thrown instanceof Error ? thrown.message : String(thrown))) : "That post is no longer here."
        if (saved !== true) {
          setPending((current) => {
            if (current[write.id] !== write) return current
            const { [write.id]: _dropped, ...rest } = current
            return rest
          })
        }
        return { write, saved }
      }),
    )
  }
  const save = (writes: StoryWrite[]) => {
    if (writes.length > 0) void send(writes)
  }

  const place = (id: string, campaign: string, index: number) => save(arrange(live, id, campaign, index))

  /**
   * A drop is shown as a line before the slot at `index`, counted with the
   * dragged post still in its old place. Once it has left that place, every
   * post after it has moved up one, so a drop further along lands one earlier.
   */
  const land = (id: string, story: { name: string; posts: readonly Card[] }, index: number) => {
    const from = story.posts.findIndex((post) => post.id === id)
    place(id, story.name, from >= 0 && from < index ? index - 1 : index)
  }

  // ── Renaming a campaign in place ───────────────────────────────────────────
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState("")
  const edit = (name: string) => {
    setDraft(name)
    setEditing(name)
  }

  /** All of a change landed, or the part that did is written back and the page says so. */
  const settle = async (writes: StoryWrite[], before: StoryWrite[], failed: string): Promise<boolean> => {
    const results = await send(writes, true)
    const refused = results.find((result) => result.saved !== true)
    if (!refused) return true
    const landed = new Set(results.filter((result) => result.saved === true).map((result) => result.write.id))
    const back = await send(before.filter((write) => landed.has(write.id)), true)
    const stuck = back.filter((result) => result.saved !== true).length
    onNotice(`${failed}${stuck ? `. ${stuck === 1 ? "One post" : `${stuck} posts`} couldn't be put back.` : ", and is back as it was."} ${typeof refused.saved === "string" ? refused.saved : ""}`.trim())
    return false
  }

  const rename = async (from: string, to: string) => {
    setEditing(null)
    const wanted = to.trim()
    const writes = renameWrites(live, from, wanted, names)
    if (writes === null) {
      onNotice(`There is already a campaign called “${names.find((name) => name !== from && sameName(name, wanted)) ?? wanted}”.`)
      return
    }
    if (!wanted || wanted === from) return
    const was = { named, order, folded }
    setNamed(renamedIn(named, from, wanted))
    keepOrder(renamedIn(names, from, wanted))
    keepFolded(renamedIn(folded, from, wanted))
    // A campaign with no post yet is only a name on this page: nothing to save.
    if (writes.length === 0) return
    if (await settle(writes, membersOf(live, from), `“${from}” couldn't be renamed`)) return
    setNamed(was.named)
    keepOrder(was.order)
    keepFolded(was.folded)
  }

  // ── Removing a campaign: its posts go back to none, and none is deleted ────
  const [undo, setUndo] = useState<{ text: string; writes: StoryWrite[] } | null>(null)
  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 20000)
    return () => clearTimeout(timer)
  }, [undo])

  const remove = async (name: string) => {
    const before = membersOf(live, name)
    setNamed((current) => current.filter((other) => other !== name))
    if (before.length === 0) return
    if (!(await settle(disbandWrites(live, name), before, `“${name}” couldn't be removed`))) return
    setUndo({ text: `“${name}” removed. ${before.length === 1 ? "Its post is" : `Its ${before.length} posts are`} not in a campaign now.`, writes: before })
  }

  const start = () => {
    const name = freshName(names)
    setNamed((current) => [...current, name])
    keepOrder([...names, name])
    keepFolded(folded.filter((other) => other !== name))
    edit(name)
  }

  const shift = (name: string, by: number) => keepOrder(moveCampaign(names, name, names.indexOf(name) + by))

  // ── Menus ──────────────────────────────────────────────────────────────────
  const under = (element: Element) => {
    const box = element.getBoundingClientRect()
    return { x: box.left, y: box.bottom + 6 }
  }

  const blockMenu = (name: string, at: { x: number; y: number }) => {
    const index = names.indexOf(name)
    setMenu({
      ...at,
      label: `${name} settings`,
      items: [
        { label: "Rename", onPick: () => edit(name) },
        { label: folded.includes(name) ? "Expand" : "Collapse", onPick: () => fold(name) },
        { label: "Move earlier", disabled: index <= 0, onPick: () => shift(name, -1) },
        { label: "Move later", disabled: index === names.length - 1, onPick: () => shift(name, 1) },
        { label: "Remove campaign", onPick: () => void remove(name) },
      ],
    })
  }

  /** Where else a post can go: the other campaigns, and out of this one. */
  const moveMenu = (post: Card, at: { x: number; y: number }) => {
    const others = stories.filter((story) => story.name !== post.campaign)
    const items: MenuItem[] = others.map((story) => ({ label: post.campaign ? `To ${story.name}` : `Add to ${story.name}`, onPick: () => place(post.id, story.name, story.posts.length) }))
    if (post.campaign) items.push({ label: "Take out", onPick: () => save(takeOut(live, post.id)) })
    if (items.length === 0) items.push({ label: "No campaigns yet", disabled: true, onPick: () => undefined })
    setMenu({ ...at, label: `Move “${postName(post)}”`, items })
  }

  /** The empty slot's list: the posts that are in no campaign yet. */
  const addMenu = (story: { name: string; posts: readonly Card[] }, at: { x: number; y: number }) => {
    const items: MenuItem[] = loose.slice(0, 12).map((post) => ({ label: postName(post), onPick: () => place(post.id, story.name, story.posts.length) }))
    if (items.length === 0) items.push({ label: "Every post is in a campaign", disabled: true, onPick: () => undefined })
    setMenu({ ...at, label: `Add a post to ${story.name}`, items })
  }

  const dragProps = (post: Card) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.stopPropagation()
      event.dataTransfer.effectAllowed = "move"
      event.dataTransfer.setData("text/plain", post.id)
      setDragging(post.id)
    },
    onDragEnd: () => {
      setDragging(null)
      setDrop(null)
    },
  })

  const slot = (post: Card, story: { name: string; posts: readonly Card[] } | null, index: number) => {
    const last = story ? index === story.posts.length - 1 : false
    const classes = ["slot", dragging === post.id ? "is-dragging" : ""]
    if (story && drop?.campaign === story.name && drop.index === index) classes.push("is-before")
    if (story && drop?.campaign === story.name && drop.index === index + 1 && last) classes.push("is-after")
    return (
      <li
        key={post.id}
        className={classes.filter(Boolean).join(" ")}
        {...dragProps(post)}
        {...pickPost(post, onOpen)}
        onDragOver={
          story
            ? (event) => {
                if (!held.current.post) return
                event.preventDefault()
                // Slots sit side by side and wrap, so the nearer half is left or right.
                const box = event.currentTarget.getBoundingClientRect()
                const at = index + (event.clientX > box.left + box.width / 2 ? 1 : 0)
                setDrop((current) => (current?.campaign === story.name && current.index === at ? current : { campaign: story.name, index: at }))
              }
            : undefined
        }
      >
        <button type="button" className="slot-open" onClick={() => onOpen(post)}>
          <span className="slot-top">
            {story && (
              <span className="slot-number" aria-hidden="true">
                {index + 1}
              </span>
            )}
            <NetworkIcons channels={post.channels} size={12} />
          </span>
          <span className="slot-title">{postName(post)}</span>
          <span className="slot-when">{noteFor(post, now)}</span>
        </button>
        {/* The same moves without dragging: for a keyboard, and for a finger. */}
        <div className="story-moves slot-moves">
          {story && (
            <>
              <button type="button" className="story-move" disabled={index === 0} onClick={() => place(post.id, story.name, index - 1)} aria-label={`Move “${postName(post)}” earlier`}>
                Earlier
              </button>
              <button type="button" className="story-move" disabled={last} onClick={() => place(post.id, story.name, index + 1)} aria-label={`Move “${postName(post)}” later`}>
                Later
              </button>
            </>
          )}
          <button type="button" className="story-move" aria-haspopup="menu" onClick={(event) => moveMenu(post, under(event.currentTarget))} aria-label={`Move “${postName(post)}” to a campaign`}>
            {story ? "Move" : "Add to"}
          </button>
        </div>
      </li>
    )
  }

  return (
    <div className="view is-story">
      <header className="view-head">
        <h1 className="view-title">Story builder</h1>
        <button type="button" className="story-start" onClick={start}>
          <PlusIcon /> New campaign
        </button>
      </header>

      {undo && (
        <p className="story-undo" role="status">
          {undo.text}
          <button
            type="button"
            className="story-move"
            onClick={() => {
              save(undo.writes)
              setUndo(null)
            }}
          >
            Undo
          </button>
        </p>
      )}

      {quiet ? (
        <p className="board-empty">{quiet}</p>
      ) : (
        <div className="story-blocks">
          {stories.map((story) => {
            const isFolded = folded.includes(story.name)
            const classes = ["story-block"]
            if (drop?.campaign === story.name) classes.push("is-target")
            if (lifted === story.name) classes.push("is-lifted")
            if (beside?.name === story.name) classes.push(beside.after ? "is-after" : "is-before")
            if (isFolded) classes.push("is-folded")
            return (
              <section
                key={story.name}
                className={classes.join(" ")}
                aria-label={story.name}
                onDragOver={(event) => {
                  const block = held.current.block
                  if (block) {
                    if (block === story.name) return
                    event.preventDefault()
                    const box = event.currentTarget.getBoundingClientRect()
                    const after = event.clientX > box.left + box.width / 2
                    setBeside((current) => (current?.name === story.name && current.after === after ? current : { name: story.name, after }))
                    return
                  }
                  if (!held.current.post) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = "move"
                  // Over the block but not over a post: the end of the story, where the empty slot is.
                  if ((event.target as HTMLElement).closest(".slot:not(.is-empty)") === null) setDrop({ campaign: story.name, index: story.posts.length })
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  const block = held.current.block
                  if (block) {
                    if (block !== story.name) {
                      // Which side it lands on is read from the drop itself, in case no dragover was drawn first.
                      const box = event.currentTarget.getBoundingClientRect()
                      const after = beside?.name === story.name ? beside.after : event.clientX > box.left + box.width / 2
                      const rest = names.filter((name) => name !== block)
                      keepOrder(moveCampaign(names, block, rest.indexOf(story.name) + (after ? 1 : 0)))
                    }
                    setLifted(null)
                    setBeside(null)
                    return
                  }
                  const id = held.current.post ?? event.dataTransfer.getData("text/plain")
                  if (id) land(id, story, drop?.campaign === story.name ? drop.index : story.posts.length)
                  setDragging(null)
                  setDrop(null)
                }}
              >
                {/* The header is the handle a block is dragged by, and a right-click on it opens the block's menu. */}
                <header
                  className="block-head"
                  draggable={editing !== story.name}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move"
                    event.dataTransfer.setData("text/plain", "")
                    setLifted(story.name)
                  }}
                  onDragEnd={() => {
                    setLifted(null)
                    setBeside(null)
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    blockMenu(story.name, { x: event.clientX, y: event.clientY })
                  }}
                >
                  <span className="block-grip" title="Drag to reorder">
                    <GripIcon />
                  </span>
                  {editing === story.name ? (
                    // Not a form element: Notion's sandbox blocks form submission, so Enter is caught on the field itself.
                    <input
                      className="block-name-input"
                      value={draft}
                      autoFocus
                      aria-label={`Rename ${story.name}`}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) => setDraft(event.target.value)}
                      onBlur={() => {
                        if (editing === story.name) void rename(story.name, draft)
                      }}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing) return
                        if (event.key === "Enter") {
                          event.preventDefault()
                          void rename(story.name, draft)
                        }
                        if (event.key === "Escape") {
                          event.preventDefault()
                          event.stopPropagation()
                          setEditing(null)
                        }
                      }}
                    />
                  ) : (
                    <button type="button" className="block-name" onClick={() => edit(story.name)} title="Rename">
                      {story.name}
                    </button>
                  )}
                  {story.posts.length > 0 && <span className="board-count">{story.posts.length}</span>}
                  <span className="block-tools">
                    <button type="button" className="block-tool" aria-expanded={!isFolded} aria-label={`${isFolded ? "Expand" : "Collapse"} ${story.name}`} onClick={() => fold(story.name)}>
                      <ChevronIcon up={!isFolded} />
                    </button>
                    <button type="button" className="block-tool" aria-haspopup="menu" aria-label={`${story.name} settings`} onClick={(event) => blockMenu(story.name, under(event.currentTarget))}>
                      <DotsIcon />
                    </button>
                  </span>
                </header>
                {!isFolded && (
                  <>
                    <ol className="slots">
                      {story.posts.map((post, index) => slot(post, story, index))}
                      <li className={drop?.campaign === story.name && drop.index === story.posts.length ? "slot is-empty is-target" : "slot is-empty"}>
                        <button type="button" className="slot-add" aria-haspopup="menu" onClick={(event) => addMenu(story, under(event.currentTarget))} aria-label={`Add a post to ${story.name}`}>
                          <PlusIcon /> Add a post
                        </button>
                      </li>
                    </ol>
                    {story.posts.length === 0 && <p className="block-note">Kept in Notion once a post is in it.</p>}
                  </>
                )}
              </section>
            )
          })}

          <section
            className={["story-block is-loose", drop?.campaign === "" ? "is-target" : "", folded.includes(LOOSE) ? "is-folded" : ""].filter(Boolean).join(" ")}
            aria-label="Not in a campaign"
            onDragOver={(event) => {
              if (!held.current.post) return
              event.preventDefault()
              setDrop((current) => (current?.campaign === "" ? current : { campaign: "", index: 0 }))
            }}
            onDrop={(event) => {
              event.preventDefault()
              if (held.current.block) return
              const id = held.current.post ?? event.dataTransfer.getData("text/plain")
              if (id) save(takeOut(live, id))
              setDragging(null)
              setDrop(null)
            }}
          >
            <header className="block-head">
              <span className="block-grip is-still">
                <SectionIcon name="draft" size={13} />
              </span>
              <h2 className="block-name is-fixed">Not in a campaign</h2>
              {loose.length > 0 && <span className="board-count">{loose.length}</span>}
              <span className="block-tools">
                <button type="button" className="block-tool" aria-expanded={!folded.includes(LOOSE)} aria-label={`${folded.includes(LOOSE) ? "Expand" : "Collapse"} posts not in a campaign`} onClick={() => fold(LOOSE)}>
                  <ChevronIcon up={!folded.includes(LOOSE)} />
                </button>
              </span>
            </header>
            {!folded.includes(LOOSE) &&
              (loose.length === 0 ? (
                <p className="block-note">{posts.length === 0 ? "Posts that haven't gone out show here." : "Every post that hasn't gone out is in a campaign."}</p>
              ) : (
                <ul className="slots">{loose.map((post, index) => slot(post, null, index))}</ul>
              ))}
          </section>
        </div>
      )}

      {menu && <Menu menu={menu} onClose={() => setMenu(null)} />}
    </div>
  )
}
