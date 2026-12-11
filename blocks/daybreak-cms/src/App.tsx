import type { ReactNode } from "react"
import { useEffect, useMemo, useRef, useState } from "react"
import type { StatusKind } from "./Composer"
import { Composer } from "./Composer"
import { POST_LIMIT, RESULT_DAYS, RESULT_LIMIT } from "./config"
import { ChevronIcon, OutIcon, PlusIcon } from "./icons"
import { Logo } from "./Logo"
import type { Photo } from "./photos"
import { bandAt, dayOfYear, photoFor } from "./photos"
import type { Post } from "./posts"
import { compact, NETWORKS, networkOf, planDesk, postName, summarise, toPosts, toResults, whenText } from "./posts"
import type { Row } from "./rows"
import { openLink, useRows, useSchemasByKey } from "./rows"

const NEWEST_FIRST = [{ key: "publishedAt", direction: "descending" as const }]

/** The clock, to the minute. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  return now
}

function Backdrop({ photo }: { photo: Photo }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    photo
      .load()
      .then((module) => alive && setUrl(module.default))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [photo])
  return (
    <div className="backdrop" style={{ backgroundColor: photo.tone }} aria-hidden="true">
      {url && <div key={url} className="backdrop-photo" style={{ backgroundImage: `url(${url})` }} />}
      <div className="backdrop-shade" />
    </div>
  )
}

function channelNote(post: Post): string {
  const names = [...new Set(post.channels.map((channel) => NETWORKS[networkOf(channel)].name))]
  return names.join(", ")
}

/**
 * One menu along the top: a button, and a sheet of rows that drops from it.
 * The page keeps one open at a time; a click anywhere else, or Escape, closes it.
 */
function Menu({ label, count, open, onToggle, children }: { label: ReactNode; count?: number; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="menu">
      <button type="button" className={open ? "menu-button is-open" : "menu-button"} aria-expanded={open} onClick={onToggle}>
        {label}
        {count !== undefined && count > 0 && <span className="menu-count">{count}</span>}
        <ChevronIcon up={open} />
      </button>
      {open && <div className="menu-list">{children}</div>}
    </div>
  )
}

function PostRows({ posts, empty, note, onOpen }: { posts: readonly Post<Row>[]; empty: string; note: (post: Post<Row>) => string; onOpen: (post: Post<Row>) => void }) {
  if (posts.length === 0) return <p className="menu-quiet">{empty}</p>
  return (
    <ul className="menu-rows">
      {posts.map((post) => (
        <li key={post.id}>
          <button type="button" className="menu-row" onClick={() => onOpen(post)}>
            <span className="menu-row-title">{postName(post)}</span>
            <span className="menu-row-note">{note(post)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function App() {
  const now = useNow()
  const photo = useMemo(() => photoFor(bandAt(now.getHours()), dayOfYear(now)), [now.getHours(), now.getDate()])

  const postRows = useRows("posts", { limit: POST_LIMIT })
  const resultRows = useRows("results", { sorts: NEWEST_FIRST, limit: RESULT_LIMIT })
  const schemas = useSchemasByKey("posts")

  const posts = useMemo(() => toPosts(postRows.rows), [postRows.rows])
  const desk = useMemo(() => planDesk(posts), [posts])
  const results = useMemo(() => toResults(resultRows.rows), [resultRows.rows])
  const summary = useMemo(() => summarise(results, now, RESULT_DAYS), [results, now])
  const recent = results.filter((result) => result.publishedAt).slice(0, 6)

  const channels = useMemo(() => {
    const schema = schemas.channels as { options?: readonly { name?: string }[] } | undefined
    return (schema?.options ?? []).flatMap((option) => (option.name ? [option.name] : []))
  }, [schemas.channels])
  const statusKind: StatusKind = (schemas.status as { type?: string } | undefined)?.type === "status" ? "status" : "select"

  const [menu, setMenu] = useState<string | null>(null)
  const toggle = (name: string) => setMenu((current) => (current === name ? null : name))

  // The post on the writing surface: an id once it exists, "new" before it does.
  // The page always has one, so it opens ready to write.
  const [open, setOpen] = useState<string>("new")
  // Counts each change of post, so a new post keeps its surface when it gains an id.
  const [session, setSession] = useState(0)
  const show = (id: string) => {
    setSession((count) => count + 1)
    setOpen(id)
    setMenu(null)
  }
  const openPost = open !== "new" ? posts.find((post) => post.id === open) : undefined

  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menu) return
    const outside = (event: PointerEvent) => {
      if (top.current && event.target instanceof Node && !top.current.contains(event.target)) setMenu(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null)
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", escape)
    }
  }, [menu])

  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const quiet = postRows.error && posts.length === 0 ? "The posts aren't reachable just now." : postRows.isLoading && posts.length === 0 ? "Fetching…" : null
  const openUrl = async (url: string) => {
    const opened = await openLink(url)
    if (opened.status === "error") setNotice(`Couldn't open that. ${opened.error.message}`)
  }

  return (
    <div className="daybreak content">
      <Backdrop photo={photo} />

      <header className="top" ref={top}>
        <div className="mark">
          <Logo className="mark-logo" />
        </div>

        <nav className="menus" aria-label="Posts">
          <button type="button" className="menu-button is-new" onClick={() => show("new")}>
            <PlusIcon /> New post
          </button>
          <Menu label="Drafts" count={desk.drafts.length} open={menu === "drafts"} onToggle={() => toggle("drafts")}>
            <PostRows
              posts={desk.drafts}
              empty={quiet ?? "Nothing in draft."}
              note={(post) => channelNote(post) || post.status || "Draft"}
              onOpen={(post) => show(post.id)}
            />
          </Menu>
          <Menu label="Going out" count={desk.queued.length} open={menu === "queued"} onToggle={() => toggle("queued")}>
            <PostRows
              posts={desk.queued}
              empty={quiet ?? "Nothing queued."}
              note={(post) => [whenText(post.publishAt, now) || post.status, channelNote(post)].filter(Boolean).join(" · ")}
              onOpen={(post) => show(post.id)}
            />
          </Menu>
          {desk.failed.length > 0 && (
            <Menu label="Needs a look" count={desk.failed.length} open={menu === "failed"} onToggle={() => toggle("failed")}>
              <PostRows posts={desk.failed} empty="" note={(post) => post.note || "Didn't send"} onOpen={(post) => show(post.id)} />
            </Menu>
          )}
          <Menu label="Published" open={menu === "published"} onToggle={() => toggle("published")}>
            <PostRows
              posts={desk.published}
              empty={quiet ?? "Nothing published yet."}
              note={(post) => whenText(post.sentAt, now) || channelNote(post)}
              onOpen={(post) => show(post.id)}
            />
          </Menu>
        </nav>

        {/* Where Daybreak has the weather: how the last month went. Press it for the posts behind the numbers. */}
        {summary.posts > 0 && (
          <div className="menu figures-menu">
            <button
              type="button"
              className={menu === "results" ? "figures is-open" : "figures"}
              aria-expanded={menu === "results"}
              aria-label={`The last ${RESULT_DAYS} days`}
              onClick={() => toggle("results")}
            >
              <span className="figures-row">
                <span className="figure">
                  <span className="figure-value">{compact(summary.impressions)}</span>
                  <span className="figure-label">seen</span>
                </span>
                <span className="figure">
                  <span className="figure-value">{summary.engagement.toFixed(1)}%</span>
                  <span className="figure-label">engaged</span>
                </span>
                <span className="figure">
                  <span className="figure-value">{summary.posts}</span>
                  <span className="figure-label">{summary.posts === 1 ? "post" : "posts"}</span>
                </span>
              </span>
              <span className="figures-period">Last {RESULT_DAYS} days</span>
            </button>
            {menu === "results" && (
              <div className="menu-list is-right">
                {summary.best && (
                  <p className="menu-best">
                    <span className="menu-best-label">Most seen</span>
                    <span className="menu-row-title">{summary.best.title}</span>
                    <span className="menu-row-note">{compact(summary.best.impressions)}</span>
                  </p>
                )}
                <ul className="menu-rows">
                  {recent.map((result) => (
                    <li key={result.id}>
                      <button type="button" className="menu-row" disabled={!result.url} onClick={() => result.url && void openUrl(result.url)}>
                        <span className="menu-row-title">{result.title}</span>
                        <span className="menu-row-note">
                          {compact(result.impressions)} seen {result.url && <OutIcon />}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="surface">
        <Composer
          key={session}
          post={openPost}
          channels={channels}
          statusKind={statusKind}
          now={now}
          onCreated={(id) => setOpen(id)}
          onClose={() => show("new")}
          onNotice={setNotice}
        />
      </main>

      <footer className="foot">
        <span className="credit">Photograph by {photo.author}</span>
      </footer>

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
