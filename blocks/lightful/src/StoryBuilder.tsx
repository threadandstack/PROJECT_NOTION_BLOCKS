import { useMemo, useState } from "react"
import { NetworkIcons, PlusIcon, SectionIcon } from "./icons"
import { pickPost } from "./picks"
import type { Post } from "./posts"
import { postName, STATUS_PUBLISHED, whenText } from "./posts"
import type { Row } from "./rows"
import type { StoryWrite } from "./story"
import { arrange, looseOf, storiesOf, takeOut, toggleShown, withWrites } from "./story"

/**
 * Story Builder: posts gathered into campaigns and put in the order they are
 * meant to be read. Up to two campaigns sit side by side, with the posts that
 * belong to none beside them. A post is dragged to its place, within a
 * campaign or across to another; the small buttons under a post do the same
 * for a keyboard or a finger, where dragging isn't to be had.
 *
 * Nothing here sends a post or changes its status. It only changes which
 * campaign a post belongs to and its number in it.
 */

type Card = Post<Row>

/** Where a dragged post would land: this campaign, before the post at this index. */
type Drop = { campaign: string; index: number }

function noteFor(post: Card, now: Date): string {
  if (post.status === STATUS_PUBLISHED) return ["Went out", whenText(post.sentAt, now)].filter(Boolean).join(" ")
  return [post.status, whenText(post.publishAt, now)].filter(Boolean).join(" · ")
}

const words = (post: Card) => post.copy.replace(/\s+/g, " ").trim()

export function StoryBuilder({
  posts,
  now,
  quiet,
  onOpen,
  onSave,
}: {
  posts: readonly Card[]
  now: Date
  /** Said in place of the lists while the posts are on their way, or can't be reached. */
  quiet: string | null
  onOpen: (post: Card) => void
  /** Save one post's campaign and number. Resolves true once Notion has taken it. */
  onSave: (post: Card, write: StoryWrite) => Promise<boolean>
}) {
  // What has been asked for but Notion hasn't sent back yet, so a post stays where it was dropped.
  const [pending, setPending] = useState<Record<string, StoryWrite>>({})
  const live = useMemo(() => withWrites(posts, pending), [posts, pending])
  // Campaigns that have a name and no post yet.
  const [named, setNamed] = useState<string[]>([])
  const stories = useMemo(() => storiesOf(live, named), [live, named])
  const loose = useMemo(() => looseOf(live).filter((post) => post.status !== STATUS_PUBLISHED), [live])

  const [picked, setPicked] = useState<string[] | null>(null)
  // Until one is pressed, the first two campaigns are showing.
  const shown = (picked ?? stories.slice(0, 2).map((story) => story.name)).filter((name) => stories.some((story) => story.name === name))
  const showing = stories.filter((story) => shown.includes(story.name)).sort((one, other) => shown.indexOf(one.name) - shown.indexOf(other.name))

  const [dragging, setDragging] = useState<string | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)

  const save = (writes: StoryWrite[]) => {
    if (writes.length === 0) return
    setPending((current) => ({ ...current, ...Object.fromEntries(writes.map((write) => [write.id, write])) }))
    for (const write of writes) {
      const post = posts.find((candidate) => candidate.id === write.id)
      if (!post) continue
      void onSave(post, write)
        .catch(() => false)
        .then((saved) => {
          // A write that failed is let go of, so the post goes back to where Notion has it.
          if (saved) return
          setPending((current) => {
            if (current[write.id] !== write) return current
            const { [write.id]: _dropped, ...rest } = current
            return rest
          })
        })
    }
  }

  const place = (id: string, campaign: string, index: number) => save(arrange(live, id, campaign, index))

  /**
   * A drop is shown as a line before the post at `index`, counted with the
   * dragged post still in its old place. Once it has left that place, every
   * post after it has moved up one, so a drop further down lands one earlier.
   */
  const land = (id: string, story: { name: string; posts: readonly Card[] }, index: number) => {
    const from = story.posts.findIndex((post) => post.id === id)
    place(id, story.name, from >= 0 && from < index ? index - 1 : index)
  }

  const [name, setName] = useState("")
  const start = () => {
    const wanted = name.trim()
    if (!wanted) return
    if (!stories.some((story) => story.name.toLowerCase() === wanted.toLowerCase())) setNamed((current) => [...current, wanted])
    const real = stories.find((story) => story.name.toLowerCase() === wanted.toLowerCase())?.name ?? wanted
    setPicked(toggleShown(shown.filter((other) => other !== real), real))
    setName("")
  }

  const dragProps = (post: Card) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.effectAllowed = "move"
      event.dataTransfer.setData("text/plain", post.id)
      setDragging(post.id)
    },
    onDragEnd: () => {
      setDragging(null)
      setDrop(null)
    },
  })

  return (
    <div className="view is-story">
      <header className="view-head">
        <h1 className="view-title">Story builder</h1>
      </header>
      <p className="view-lede">Drag posts into the order they should be read.</p>

      <div className="story-bar">
        <div className="story-picks" role="group" aria-label="Campaigns on screen">
          {stories.map((story) => (
            <button key={story.name} type="button" className={shown.includes(story.name) ? "story-pick is-on" : "story-pick"} aria-pressed={shown.includes(story.name)} onClick={() => setPicked(toggleShown(shown, story.name))}>
              {story.name}
              <span className="board-count">{story.posts.length}</span>
            </button>
          ))}
        </div>
        {/* Not a form element: Notion's sandbox blocks form submission, so Enter is caught on the field itself. */}
        <div className="scratch-add story-new">
          <PlusIcon />
          <input
            className="scratch-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Name a new campaign"
            aria-label="A new campaign's name"
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return
              event.preventDefault()
              start()
            }}
          />
        </div>
      </div>

      {quiet ? (
        <p className="board-empty">{quiet}</p>
      ) : (
        <div className="story-columns" style={{ gridTemplateColumns: `repeat(${Math.max(1, showing.length)}, minmax(0, 1.2fr)) minmax(0, 1fr)` }}>
          {showing.length === 0 && (
            <section className="story-column" aria-label="No campaign showing">
              <h2 className="board-heading">
                <SectionIcon name="campaign" />
                Campaigns
              </h2>
              <p className="board-empty">{stories.length ? "Press a campaign above to see its story." : "No campaigns yet. Name one above, then bring posts across."}</p>
            </section>
          )}

          {showing.map((story) => (
            <section
              key={story.name}
              className={drop?.campaign === story.name ? "story-column is-target" : "story-column"}
              aria-label={story.name}
              onDragOver={(event) => {
                if (!dragging) return
                event.preventDefault()
                event.dataTransfer.dropEffect = "move"
                // Over the column but not over a post: the end of the story.
                if ((event.target as HTMLElement).closest(".story-card") === null) setDrop({ campaign: story.name, index: story.posts.length })
              }}
              onDrop={(event) => {
                event.preventDefault()
                const id = dragging ?? event.dataTransfer.getData("text/plain")
                if (id) land(id, story, drop?.campaign === story.name ? drop.index : story.posts.length)
                setDragging(null)
                setDrop(null)
              }}
            >
              <h2 className="board-heading">
                <SectionIcon name="campaign" />
                {story.name}
                {story.posts.length > 0 && <span className="board-count">{story.posts.length}</span>}
              </h2>
              {story.posts.length === 0 ? (
                <p className="board-empty story-empty">Nothing in this campaign yet. Drag a post here, or press “Add” on one.</p>
              ) : (
                <ol className="story-cards">
                  {story.posts.map((post, index) => (
                    <li
                      key={post.id}
                      className={["story-card", dragging === post.id ? "is-dragging" : "", drop?.campaign === story.name && drop.index === index ? "is-before" : "", drop?.campaign === story.name && drop.index === index + 1 && index === story.posts.length - 1 ? "is-after" : ""].filter(Boolean).join(" ")}
                      {...dragProps(post)}
                      {...pickPost(post, onOpen)}
                      onDragOver={(event) => {
                        if (!dragging) return
                        event.preventDefault()
                        const box = event.currentTarget.getBoundingClientRect()
                        const after = event.clientY > box.top + box.height / 2
                        const shownAt = index + (after ? 1 : 0)
                        setDrop((current) => (current?.campaign === story.name && current.index === shownAt ? current : { campaign: story.name, index: shownAt }))
                      }}
                    >
                      <span className="story-number" aria-hidden="true">
                        {index + 1}
                      </span>
                      <div className="story-body">
                        <button type="button" className="story-open" onClick={() => onOpen(post)}>
                          <span className="board-card-title">{postName(post)}</span>
                          {words(post) && <span className="board-card-words">{words(post)}</span>}
                          <span className="board-card-note story-note">
                            <NetworkIcons channels={post.channels} size={12} />
                            {noteFor(post, now)}
                          </span>
                        </button>
                        <div className="story-moves">
                          <button type="button" className="story-move" disabled={index === 0} onClick={() => place(post.id, story.name, index - 1)} aria-label={`Move “${postName(post)}” earlier`}>
                            Earlier
                          </button>
                          <button type="button" className="story-move" disabled={index === story.posts.length - 1} onClick={() => place(post.id, story.name, index + 1)} aria-label={`Move “${postName(post)}” later`}>
                            Later
                          </button>
                          {showing
                            .filter((other) => other.name !== story.name)
                            .map((other) => (
                              <button key={other.name} type="button" className="story-move" onClick={() => place(post.id, other.name, other.posts.length)} aria-label={`Move “${postName(post)}” to ${other.name}`}>
                                To {other.name}
                              </button>
                            ))}
                          <button type="button" className="story-move" onClick={() => save(takeOut(live, post.id))} aria-label={`Take “${postName(post)}” out of ${story.name}`}>
                            Take out
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ))}

          <section
            className={drop?.campaign === "" ? "story-column is-loose is-target" : "story-column is-loose"}
            aria-label="Not in a campaign"
            onDragOver={(event) => {
              if (!dragging) return
              event.preventDefault()
              setDrop((current) => (current?.campaign === "" ? current : { campaign: "", index: 0 }))
            }}
            onDrop={(event) => {
              event.preventDefault()
              const id = dragging ?? event.dataTransfer.getData("text/plain")
              if (id) save(takeOut(live, id))
              setDragging(null)
              setDrop(null)
            }}
          >
            <h2 className="board-heading">
              <SectionIcon name="draft" />
              Not in a campaign
              {loose.length > 0 && <span className="board-count">{loose.length}</span>}
            </h2>
            {loose.length === 0 ? (
              <p className="board-empty">{posts.length === 0 ? "Posts that haven't gone out show here, ready to bring into a campaign." : "Every post that hasn't gone out is in a campaign."}</p>
            ) : (
              <ul className="story-cards">
                {loose.map((post) => (
                  <li key={post.id} className={dragging === post.id ? "story-card is-dragging" : "story-card"} {...dragProps(post)} {...pickPost(post, onOpen)}>
                    <div className="story-body">
                      <button type="button" className="story-open" onClick={() => onOpen(post)}>
                        <span className="board-card-title">{postName(post)}</span>
                        <span className="board-card-note story-note">
                          <NetworkIcons channels={post.channels} size={12} />
                          {noteFor(post, now)}
                        </span>
                      </button>
                      {showing.length > 0 && (
                        <div className="story-moves">
                          {showing.map((story) => (
                            <button key={story.name} type="button" className="story-move" onClick={() => place(post.id, story.name, story.posts.length)} aria-label={`Add “${postName(post)}” to ${story.name}`}>
                              Add to {story.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
