import { useEffect, useMemo, useRef, useState } from "react"
import { withCommas } from "./analytics"
import { RESULT_DAYS } from "./config"
import { byWeek, compare, comparedLine, homeLine, latest } from "./glance"
import type { SectionName } from "./icons"
import { GoIcon, NetworkIcons, PlusIcon, SectionIcon } from "./icons"
import type { Board, Post, Result } from "./posts"
import { pickPost } from "./picks"
import { postName, whenText } from "./posts"
import { shortDay } from "./snapshots"
import { SILENT } from "./states"
import type { Row } from "./rows"
import type { Video } from "./videoPlan"
import { homeVideos, videoNote } from "./videoPlan"

/**
 * Where the page opens: what is in motion on the left, how it is going on the
 * right. Nothing here is new information; it is the board, the scratchpad and
 * the analytics, each cut down to what is worth knowing at a glance, and each
 * heading leads on to the full view. Everything rests on the photograph.
 */

/** The weeks as one line: no axis and no pane, with the week under the pointer written out above it. */
function Weeks({ results, now }: { results: readonly Result[]; now: Date }) {
  const day = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  const weeks = useMemo(() => byWeek(results, now), [results, day])
  const frame = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = frame.current
    if (!node) return
    const measure = () => setWidth(node.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const [hover, setHover] = useState<number | null>(null)

  const HEIGHT = 84
  const PAD = { top: 10, side: 6, bottom: 6 }
  const top = Math.max(1, ...weeks.map((week) => week.impressions))
  const plot = Math.max(0, width - PAD.side * 2)
  const x = (index: number) => PAD.side + (weeks.length < 2 ? 0 : (plot * index) / (weeks.length - 1))
  const y = (value: number) => PAD.top + (HEIGHT - PAD.top - PAD.bottom) * (1 - value / top)
  const path = weeks.map((week, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(week.impressions).toFixed(1)}`).join(" ")
  const at = hover ?? weeks.length - 1
  const shown = weeks[at]
  if (!shown || weeks.every((week) => week.posts === 0)) return null

  return (
    <figure className="growth home-weeks">
      <figcaption className="growth-head">
        <span className="composer-label">Seen, week by week</span>
        <span className="growth-now">
          {withCommas(shown.impressions)} · {hover === null || at === weeks.length - 1 ? "this week" : `week of ${shortDay(shown.start)}`} · {shown.posts} {shown.posts === 1 ? "post" : "posts"}
        </span>
      </figcaption>
      <div
        className="growth-frame"
        ref={frame}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(event) => {
          if (plot <= 0) return
          const box = event.currentTarget.getBoundingClientRect()
          const part = (event.clientX - box.left - PAD.side) / plot
          setHover(Math.max(0, Math.min(weeks.length - 1, Math.round(part * (weeks.length - 1)))))
        }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label="Impressions for each of the last twelve weeks. The figures are in the table that follows.">
            <line className="chart-base" x1={PAD.side} x2={width - PAD.side} y1={y(0)} y2={y(0)} />
            {hover !== null && <line className="chart-cross" x1={x(at)} x2={x(at)} y1={PAD.top} y2={y(0)} />}
            <path className="chart-line" d={path} pathLength={1} />
            <circle className="chart-dot is-hover" cx={x(at)} cy={y(shown.impressions)} r={4.5} />
          </svg>
        )}
      </div>
      <div className="growth-foot">
        <span>{shortDay(weeks[0].start)}</span>
        <span>This week</span>
      </div>
      <table className="sr-only">
        <caption>Impressions for each of the last twelve weeks</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            <th scope="col">Impressions</th>
            <th scope="col">Posts</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week.start}>
              <th scope="row">{shortDay(week.start)}</th>
              <td>{withCommas(week.impressions)}</td>
              <td>{week.posts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/** A heading that leads somewhere: the section's name, and the full view a press away. */
function Lead({ icon, label, count, more, onMore }: { icon: SectionName; label: string; count?: number; more: string; onMore: () => void }) {
  return (
    <h2 className="board-heading home-heading">
      <span className="home-heading-name">
        <SectionIcon name={icon} />
        {label}
        {count !== undefined && count > 0 && <span className="board-count">{count}</span>}
      </span>
      <button type="button" className="home-more" onClick={onMore} aria-label={`Open ${more}`} title={more}>
        <GoIcon />
      </button>
    </h2>
  )
}

function Cards({ posts, note, onOpen }: { posts: readonly Post<Row>[]; note: (post: Post<Row>) => string; onOpen: (post: Post<Row>) => void }) {
  return (
    <ul className="board-cards">
      {posts.map((post) => (
        <li key={post.id} {...pickPost(post, onOpen)}>
          <button type="button" className="board-card home-card" onClick={() => onOpen(post)}>
            <span className="home-result-name">
              {post.channels.length > 0 ? <NetworkIcons channels={post.channels} /> : <SectionIcon name="draft" size={14} />}
              <span className="board-card-title">{postName(post)}</span>
            </span>
            {note(post) && <span className="board-card-note">{note(post)}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Home({
  board,
  results,
  now,
  quiet,
  figuresQuiet,
  hasResults,
  videos,
  videosQuiet,
  onOpenVideo,
  onOpen,
  onPick,
  onGo,
  onNew,
  onAdd,
}: {
  board: Board<Post<Row>>
  results: readonly Result[]
  now: Date
  /** Said in place of the lists while the posts are on their way, or can't be reached. */
  quiet: string | null
  /** The same for the figures, which come from another database. */
  figuresQuiet: string | null
  hasResults: boolean
  /** The videos being planned, from their own database. */
  videos: readonly Video<Row>[]
  /** Said in place of them while they are on their way, or can't be reached. */
  videosQuiet: string | null
  onOpenVideo: (video: Video<Row>) => void
  onOpen: (post: Post<Row>) => void
  /** A published post chosen from the short list. */
  onPick: (result: Result) => void
  onGo: (view: "board" | "scratch" | "analytics" | "videos") => void
  /** Start writing a new post. */
  onNew: () => void
  /** Make an idea from a name. Resolves true once Notion has taken it. */
  onAdd: (name: string) => Promise<boolean>
}) {
  const day = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  const compared = useMemo(() => compare(results, now, RESULT_DAYS), [results, day])
  const recent = useMemo(() => latest(results), [results])

  const [name, setName] = useState("")
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState("")
  // The idea didn't reach Notion: said under the field, with the name still in it.
  const [failed, setFailed] = useState(false)
  const add = async () => {
    const wanted = name.trim()
    if (!wanted || adding) return
    setAdding(true)
    setFailed(false)
    const made = await onAdd(wanted).catch(() => false)
    setAdding(false)
    setFailed(!made)
    if (!made) return
    setName("")
    setAdded(wanted)
  }

  const going = board.queued.slice(0, 3)
  const drafts = board.drafts.slice(0, 3)
  const waiting = board.ideas.length + board.held.length
  const moved = comparedLine(compared, RESULT_DAYS)
  const filming = useMemo(() => homeVideos(videos), [videos])

  return (
    <div className="view home">
      <header className="home-head">
        <h1 className="view-title">{quiet ?? homeLine(board)}</h1>
      </header>

      <div className="home-columns">
        {/* What is in motion. */}
        <div className="home-column">
          {board.failed.length > 0 && (
            <section aria-label="Needs a look">
              <Lead icon="look" label="Needs a look" count={board.failed.length} more="the content board" onMore={() => onGo("board")} />
              <Cards posts={board.failed} note={(post) => post.note || "Didn't send"} onOpen={onOpen} />
            </section>
          )}

          <section aria-label="Going out">
            <Lead icon="out" label="Going out" count={board.queued.length} more="the content board" onMore={() => onGo("board")} />
            {going.length === 0 ? (
              <p className="board-empty">{quiet === null ? "Posts you schedule show here." : SILENT}</p>
            ) : (
              <Cards posts={going} note={(post) => whenText(post.publishAt, now) || post.status} onOpen={onOpen} />
            )}
          </section>

          <section aria-label="In draft">
            <Lead icon="draft" label="In draft" count={board.drafts.length} more="the content board" onMore={() => onGo("board")} />
            {drafts.length === 0 ? (
              quiet === null ? (
                <p className="board-empty">
                  Posts you are writing show here.
                  <button type="button" className="empty-step" onClick={onNew}>
                    <PlusIcon /> Start one
                  </button>
                </p>
              ) : (
                <p className="board-empty">{SILENT}</p>
              )
            ) : <Cards posts={drafts} note={(post) => (post.channels.length > 0 ? "" : "No channel yet")} onOpen={onOpen} />}
          </section>

          <section aria-label="Ideas">
            <Lead icon="ideas" label="Ideas" count={waiting} more="the scratchpad" onMore={() => onGo("scratch")} />
            {/* Not a form element: Notion's sandbox blocks form submission, so Enter is caught on the field itself. */}
            <div className="scratch-add home-add">
              <PlusIcon />
              <input
                className="scratch-input"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setAdded("")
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
            {added && (
              <p className="board-empty" role="status">
                “{added}” is on the scratchpad.
              </p>
            )}
          </section>

          <section aria-label="Videos">
            <Lead icon="making" label="Videos" count={filming.making || filming.ideas} more="videos" onMore={() => onGo("videos")} />
            {filming.shown.length === 0 ? (
              <p className="board-empty">{videosQuiet ?? filming.line}</p>
            ) : (
              <ul className="board-cards">
                {filming.shown.map((video) => (
                  <li key={video.id}>
                    <button type="button" className="board-card home-card" onClick={() => onOpenVideo(video)}>
                      <span className="home-result-name">
                        <SectionIcon name="making" size={14} />
                        <span className="board-card-title">{video.title}</span>
                      </span>
                      <span className="board-card-note">{videoNote(video, shortDay)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* How it is going. */}
        <div className="home-column">
          <section aria-label={`The last ${RESULT_DAYS} days`}>
            <Lead icon="trend" label={`Last ${RESULT_DAYS} days`} more="analytics" onMore={() => onGo("analytics")} />
            {!hasResults ? (
              <p className="board-empty">{figuresQuiet ?? "Figures show here once a post has gone out."}</p>
            ) : (
              <>
                {/* The figures themselves are at the top of the page; here is how they moved. */}
                {moved && <p className="home-moved">{moved}</p>}
                <Weeks results={results} now={now} />
              </>
            )}
          </section>

          {recent.length > 0 && (
            <section aria-label="Just published">
              <Lead icon="done" label="Just published" more="analytics" onMore={() => onGo("analytics")} />
              <ul className="board-cards">
                {recent.map((result) => (
                  <li key={result.id}>
                    <button type="button" className="board-card home-card is-result" onClick={() => onPick(result)}>
                      <span className="home-result-name">
                        <NetworkIcons channels={[result.channel || result.service]} />
                        <span className="board-card-title">{result.title}</span>
                      </span>
                      <span className="board-card-note">
                        {[whenText(result.publishedAt, now), result.hasImpressions ? `${withCommas(result.impressions)} seen` : "", result.hasEngagement ? `${result.engagement.toFixed(1)}% engaged` : ""]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

        </div>
      </div>
    </div>
  )
}
