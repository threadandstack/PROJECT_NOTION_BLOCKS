import { useEffect, useMemo, useState } from "react"
import { resultsFor, withCommas } from "./analytics"
import type { MetricName, SectionName } from "./icons"
import { CircleIcon, MetricIcon, NetworkIcons, PlusIcon, SectionIcon } from "./icons"
import type { Board as BoardPlan, Post, Result } from "./posts"
import { pickedIds, pickPost } from "./picks"
import { boardDrop, boardMoves, circleFor, isLoose, nextStep, postName, ringOf, STATUS_IDEA, whenText } from "./posts"
import type { Row } from "./rows"
import { SILENT } from "./states"

/**
 * The three ways of looking over the posts: the board (what is being written
 * and what is going out), the scratch pad (ideas, which are only a name) and
 * the published list. All three rest straight on the photograph: columns and
 * rows are marked by a heading and a hairline, not by boxes.
 */

/** The first couple of lines of a post's words, for a card. */
function snippet(post: Post): string {
  const words = post.copy.trim().replace(/\s*\n+\s*/g, " ")
  return post.title && words ? words : ""
}

// ── The board ────────────────────────────────────────────────────────────────

type Column = { key: string; icon: SectionName; label: string; posts: readonly Post<Row>[]; empty: string; note: (post: Post<Row>) => string }

export function Board({
  board,
  now,
  quiet,
  onOpen,
  onNew,
  onMove,
}: {
  board: BoardPlan<Post<Row>>
  now: Date
  quiet: string | null
  onOpen: (post: Post<Row>) => void
  onNew: () => void
  /** Put posts in another column: sets each one's status. */
  onMove: (posts: readonly Post<Row>[], status: string) => void
}) {
  // The card being dragged, the column it is over, and why a column won't take it.
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [refused, setRefused] = useState<{ column: string; why: string } | null>(null)
  // Why a column wouldn't take a card is said for a few seconds, then goes.
  useEffect(() => {
    if (!refused) return
    const timer = setTimeout(() => setRefused(null), 6000)
    return () => clearTimeout(timer)
  }, [refused])
  const everyPost = [...board.drafts, ...board.held, ...board.queued, ...board.failed, ...board.published]

  /** Drop the dragged card on a column. If it is one of several chosen, they all go. */
  const dropOn = (column: string, id: string | null) => {
    setDragging(null)
    setOver(null)
    const drop = boardDrop(column)
    if (!id) return
    if ("refuse" in drop) return setRefused({ column, why: drop.refuse })
    setRefused(null)
    const chosen = pickedIds()
    const ids = chosen.includes(id) ? chosen : [id]
    const moving = everyPost.filter((post) => ids.includes(post.id) && isLoose(post) && post.status !== drop.status)
    if (moving.length > 0) onMove(moving, drop.status)
  }
  const columns: Column[] = [
    { key: "drafts", icon: "draft", label: "Drafting", posts: board.drafts, empty: "Posts you are writing show here.", note: (post) => (post.channels.length > 0 ? "" : "No channel yet") },
    { key: "held", icon: "hold", label: "On hold", posts: board.held, empty: "Posts you pause show here.", note: (post) => (post.channels.length > 0 ? "" : "No channel yet") },
    {
      key: "queued",
      icon: "out",
      label: "Going out",
      posts: board.queued,
      empty: "Posts you schedule show here.",
      note: (post) => whenText(post.publishAt, now) || post.status,
    },
    ...(board.failed.length
      ? [{ key: "failed", icon: "look" as const, label: "Needs a look", posts: board.failed, empty: "", note: (post: Post<Row>) => post.note || "Didn't send" }]
      : []),
    {
      key: "published",
      icon: "done",
      label: "Just published",
      posts: board.published.slice(0, 5),
      empty: "Posts that have gone out show here.",
      note: (post) => whenText(post.sentAt, now),
    },
  ]
  return (
    <div className="view">
      <header className="view-head">
        <h1 className="view-title">Content board</h1>
      </header>
      <div className="board" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
        {columns.map((column, place) => (
          <section
            key={column.key}
            className={over === column.key ? ("refuse" in boardDrop(column.key) ? "board-column is-refusing" : "board-column is-target") : "board-column"}
            aria-label={column.label}
            onDragOver={(event) => {
              // A column that won't take the card still accepts the drop, so it can say why.
              event.preventDefault()
              event.dataTransfer.dropEffect = "move"
              if (over === column.key) return
              setOver(column.key)
              // The reason shows as soon as the card is over the column, and again on the drop.
              const drop = boardDrop(column.key)
              if (dragging && "refuse" in drop) setRefused({ column: column.key, why: drop.refuse })
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver((current) => (current === column.key ? null : current))
            }}
            onDrop={(event) => {
              event.preventDefault()
              dropOn(column.key, dragging ?? event.dataTransfer.getData("text/plain"))
            }}
          >
            <h2 className="board-heading">
              <SectionIcon name={column.icon} />
              {column.label}
              {column.posts.length > 0 && <span className="board-count">{column.posts.length}</span>}
            </h2>
            {refused?.column === column.key && (
              <p className="board-empty board-refusal" role="status">
                {refused.why}
              </p>
            )}
            {column.posts.length === 0 ? (
              <p className="board-empty">
                {quiet === null ? column.empty : place === 0 ? quiet : SILENT}
                {quiet === null && column.key === "drafts" && (
                  <button type="button" className="empty-step" onClick={onNew}>
                    <PlusIcon /> Start one
                  </button>
                )}
              </p>
            ) : (
              <ul className="board-cards">
                {column.posts.map((post) => (
                  <li
                    key={post.id}
                    className={dragging === post.id ? "board-item is-dragging" : isLoose(post) ? "board-item is-loose" : "board-item"}
                    {...pickPost(post, onOpen)}
                    {...(isLoose(post)
                      ? {
                          draggable: true,
                          onDragStart: (event: React.DragEvent) => {
                            event.dataTransfer.effectAllowed = "move"
                            event.dataTransfer.setData("text/plain", post.id)
                            setDragging(post.id)
                          },
                          onDragEnd: () => {
                            setDragging(null)
                            setOver(null)
                          },
                        }
                      : {})}
                  >
                    <button type="button" className="board-card" onClick={() => onOpen(post)}>
                      <span className="board-card-title">{postName(post)}</span>
                      {snippet(post) && <span className="board-card-words">{snippet(post)}</span>}
                      {/* Which networks it is for, as marks, then when: the names don't need writing out. */}
                      <span className="board-card-meta">
                        <NetworkIcons channels={post.channels} />
                        {column.note(post) && <span className="board-card-note">{column.note(post)}</span>}
                      </span>
                    </button>
                    {/* The same move without dragging: for a keyboard, and for a finger. */}
                    {boardMoves(post).length > 0 && (
                      <div className="story-moves board-moves">
                        {boardMoves(post).map((move) => (
                          <button key={move.column} type="button" className="story-move" onClick={() => onMove([post], move.status)} aria-label={`Move “${postName(post)}” ${move.label.toLowerCase()}`}>
                            {move.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

// ── The scratch pad ──────────────────────────────────────────────────────────

/** How many scratchpad rows show before "Show all": about what the eye takes in at once. */
const SCRATCH_SHOWN = 7

export function ScratchPad({
  ideas,
  quiet,
  onAdd,
  onOpen,
  onDraft,
  onStep,
}: {
  /** Everything not yet sent on its way: ideas, drafts and posts on hold. */
  ideas: readonly Post<Row>[]
  quiet: string | null
  /** Make an idea from a name. Resolves true once Notion has taken it. */
  onAdd: (name: string) => Promise<boolean>
  onOpen: (post: Post<Row>) => void
  /** Move an idea on to drafting and open it to write. */
  onDraft: (post: Post<Row>) => void
  /** Move a post on to its next step, in place. */
  onStep: (post: Post<Row>) => void
}) {
  const [name, setName] = useState("")
  const [adding, setAdding] = useState(false)
  // A short list first: the rest is one press away, and stays open once asked for.
  const [every, setEvery] = useState(false)
  const shown = every ? ideas : ideas.slice(0, SCRATCH_SHOWN)
  // The idea didn't reach Notion: said under the field, with the name still in it.
  const [failed, setFailed] = useState(false)
  const add = async () => {
    const wanted = name.trim()
    if (!wanted || adding) return
    setAdding(true)
    setFailed(false)
    // Whatever happens, the field comes back: a failure is said here and by the page, never by a dead field.
    const made = await onAdd(wanted).catch(() => false)
    setAdding(false)
    setFailed(!made)
    if (made) setName("")
  }
  return (
    <div className="view is-scratch">
      <header className="view-head">
        <h1 className="view-title">Scratchpad</h1>
      </header>
      <p className="view-lede">Press a circle to move a post on a step.</p>

      {/* Not a form element: Notion's sandbox blocks form submission, so Enter is caught on the field itself. */}
      <div className="scratch-add">
        <PlusIcon />
        <input
          className="scratch-input"
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setFailed(false)
          }}
          placeholder="Add an idea"
          aria-label="A new idea's name"
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return
            event.preventDefault()
            void add()
          }}
          readOnly={adding}
        />
      </div>
      {failed && (
        <p className="board-empty is-wrong" role="alert">
          Not added, and still in the field. Press Enter to try again.
        </p>
      )}

      {ideas.length === 0 ? (
        <p className="board-empty">{quiet ?? "Ideas you add wait here."}</p>
      ) : (
        <ul className="scratch-list">
          {shown.map((idea) => (
            <li key={idea.id} className="scratch-row" {...pickPost(idea, onOpen)} onClick={() => onOpen(idea)}>
              <button
                type="button"
                className="scratch-step"
                onClick={(event) => {
                  event.stopPropagation()
                  onStep(idea)
                }}
                aria-label={`${idea.status}. Move to ${nextStep(idea.status).status}`}
                title={`${idea.status}: press for ${nextStep(idea.status).status}`}
              >
                <CircleIcon ring={ringOf(circleFor(idea).name) ?? "dashed"} color={circleFor(idea).color} />
              </button>
              <button type="button" className="scratch-idea">
                {postName(idea)}
              </button>
              {idea.status === STATUS_IDEA && (
                <button type="button" className="composer-link scratch-start" onClick={(event) => { event.stopPropagation(); onDraft(idea) }}>
                  Start drafting
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {ideas.length > SCRATCH_SHOWN && (
        <button type="button" className="view-more" aria-expanded={every} onClick={() => setEvery(!every)}>
          {every ? "Show fewer" : `Show all ${ideas.length}`}
        </button>
      )}
    </div>
  )
}

// ── Published ────────────────────────────────────────────────────────────────

const percent = (value: number) => `${value.toFixed(1)}%`

function Heading({ icon, label }: { icon: MetricName; label: string }) {
  return (
    <th scope="col" className="is-number">
      <span className="list-heading">
        <MetricIcon name={icon} size={14} />
        {label}
      </span>
    </th>
  )
}

export function PublishedList({
  posts,
  results,
  now,
  quiet,
  onOpen,
}: {
  posts: readonly Post<Row>[]
  results: readonly Result[]
  now: Date
  quiet: string | null
  onOpen: (post: Post<Row>) => void
}) {
  // Each post's own figures, added across the channels it went to.
  const rows = useMemo(
    () =>
      posts.map((post) => {
        const mine = resultsFor(post, results)
        const rated = mine.filter((result) => result.hasEngagement)
        return {
          post,
          found: mine.length > 0,
          seen: mine.some((result) => result.hasImpressions),
          impressions: mine.reduce((sum, result) => sum + result.impressions, 0),
          engagement: rated.length ? rated.reduce((sum, result) => sum + result.engagement, 0) / rated.length : undefined,
          reactions: mine.reduce((sum, result) => sum + result.reactions, 0),
          comments: mine.reduce((sum, result) => sum + result.comments, 0),
        }
      }),
    [posts, results]
  )
  return (
    <div className="view is-under">
      <header className="view-head">
        <h2 className="view-title">Published from here</h2>
      </header>
      {rows.length === 0 ? (
        <p className="board-empty">{quiet ?? "Posts that have gone out are listed here with their figures."}</p>
      ) : (
        <div className="top-scroll">
          <table className="posts-table list-table">
            <thead>
              <tr>
                <th scope="col">Post</th>
                <th scope="col">Went out</th>
                <Heading icon="impressions" label="Impressions" />
                <Heading icon="engagement" label="Engagement" />
                <Heading icon="reactions" label="Reactions" />
                <Heading icon="comments" label="Comments" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ post, found, seen, impressions, engagement, reactions, comments }) => (
                <tr key={post.id} className="is-pick" onClick={() => onOpen(post)}>
                  <th scope="row">
                    <button type="button" className="top-link">
                      <NetworkIcons channels={post.channels} gutter />
                      <span className="top-title">{postName(post)}</span>
                    </button>
                  </th>
                  <td className="list-when">{whenText(post.sentAt, now)}</td>
                  <td className="is-number">{found && seen ? withCommas(impressions) : "–"}</td>
                  <td className="is-number">{engagement === undefined ? "–" : percent(engagement)}</td>
                  <td className="is-number">{found ? withCommas(reactions) : "–"}</td>
                  <td className="is-number">{found ? withCommas(comments) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
