import { useEffect, useMemo, useState } from "react"
import type { StatusKind } from "./Composer"
import { Composer } from "./Composer"
import { POST_LIMIT, RESULT_DAYS, RESULT_LIMIT, SIBLINGS, THIS_PAGE } from "./config"
import { OutIcon, PlusIcon } from "./icons"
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

/** Buttons to the other pages in the family: a link of the same name in the bound links database. */
function Switcher({ onNotice }: { onNotice: (message: string) => void }) {
  const { rows } = useRows("pages", { limit: 100 })
  const links = SIBLINGS.flatMap(({ name, url: fixed }) => {
    if (fixed) return [{ name, url: fixed }]
    const row = rows.find((candidate) => String(candidate.propertiesByKey.title ?? "").trim().toLowerCase() === name.toLowerCase())
    const url = row && typeof row.propertiesByKey.url === "string" ? row.propertiesByKey.url : ""
    return url ? [{ name, url }] : []
  })
  return (
    <nav className="switcher" aria-label="Pages">
      {links.map((link) => (
        <button
          key={link.name}
          type="button"
          className="switch"
          onClick={async () => {
            const result = await openLink(link.url)
            if (result.status === "error") onNotice(`Couldn't open ${link.name}. ${result.error.message}`)
          }}
        >
          {link.name}
        </button>
      ))}
      <span className="switch is-here" aria-current="page">
        {THIS_PAGE}
      </span>
    </nav>
  )
}

function channelNote(post: Post): string {
  const names = [...new Set(post.channels.map((channel) => NETWORKS[networkOf(channel)].name))]
  return names.join(", ")
}

function PostList({
  heading,
  posts,
  empty,
  note,
  onOpen,
}: {
  heading: string
  posts: readonly Post<Row>[]
  empty: string
  note: (post: Post<Row>) => string
  onOpen: (post: Post<Row>) => void
}) {
  return (
    <section className="list" aria-label={heading}>
      <h2 className="list-heading">
        {heading}
        {posts.length > 0 && <span className="list-count">{posts.length}</span>}
      </h2>
      {posts.length === 0 ? (
        <p className="list-quiet">{empty}</p>
      ) : (
        <ul className="list-rows">
          {posts.map((post) => (
            <li key={post.id}>
              <button type="button" className="list-row" onClick={() => onOpen(post)}>
                <span className="list-title">{postName(post)}</span>
                <span className="list-note">{note(post)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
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
  const recent = results.filter((result) => result.publishedAt).slice(0, 5)

  const channels = useMemo(() => {
    const schema = schemas.channels as { options?: readonly { name?: string }[] } | undefined
    return (schema?.options ?? []).flatMap((option) => (option.name ? [option.name] : []))
  }, [schemas.channels])
  const statusKind: StatusKind = (schemas.status as { type?: string } | undefined)?.type === "status" ? "status" : "select"

  // The post open in the writing screen: an id once it exists, "new" before it does.
  const [open, setOpen] = useState<string | null>(null)
  // Counts each time the writing screen is opened, so a new post keeps its screen when it gains an id.
  const [session, setSession] = useState(0)
  const show = (id: string) => {
    setSession((count) => count + 1)
    setOpen(id)
  }
  const openPost = open && open !== "new" ? posts.find((post) => post.id === open) : undefined

  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  const unreachable = postRows.error && posts.length === 0

  return (
    <div className="daybreak content">
      <Backdrop photo={photo} />

      <header className="top">
        <Switcher onNotice={setNotice} />
        <button type="button" className="chip new-post" onClick={() => show("new")}>
          <PlusIcon /> New post
        </button>
      </header>

      <main className="desk">
        <div className="desk-lists panel">
          <h1 className="desk-title">Content</h1>
          {unreachable ? (
            <p className="list-quiet">The posts aren't reachable just now.</p>
          ) : postRows.isLoading && posts.length === 0 ? (
            <p className="list-quiet">Fetching…</p>
          ) : (
            <>
              {desk.failed.length > 0 && (
                <PostList heading="Needs a look" posts={desk.failed} empty="" note={(post) => post.note || "Didn't send"} onOpen={(post) => show(post.id)} />
              )}
              <PostList
                heading="Drafts"
                posts={desk.drafts}
                empty="Nothing in draft. Start one with New post."
                note={(post) => channelNote(post) || post.status || "Draft"}
                onOpen={(post) => show(post.id)}
              />
              <PostList
                heading="Going out"
                posts={desk.queued}
                empty="Nothing queued."
                note={(post) => [whenText(post.publishAt, now) || post.status, channelNote(post)].filter(Boolean).join(" · ")}
                onOpen={(post) => show(post.id)}
              />
            </>
          )}
        </div>

        <aside className="desk-results panel" aria-label="How it went">
          <h2 className="list-heading">The last {RESULT_DAYS} days</h2>
          {resultRows.error && results.length === 0 ? (
            <p className="list-quiet">The results aren't reachable just now.</p>
          ) : summary.posts === 0 ? (
            <p className="list-quiet">{resultRows.isLoading ? "Fetching…" : "No results yet."}</p>
          ) : (
            <dl className="figures">
              <div className="figure">
                <dt>Posts</dt>
                <dd>{summary.posts}</dd>
              </div>
              <div className="figure">
                <dt>Impressions</dt>
                <dd>{compact(summary.impressions)}</dd>
              </div>
              <div className="figure">
                <dt>Engagement</dt>
                <dd>{summary.engagement.toFixed(1)}%</dd>
              </div>
            </dl>
          )}
          {summary.best && (
            <p className="best">
              <span className="best-label">Most seen</span>
              {summary.best.title}
              <span className="best-figure">{compact(summary.best.impressions)}</span>
            </p>
          )}
          {recent.length > 0 && (
            <>
              <h2 className="list-heading">Lately</h2>
              <ul className="list-rows">
                {recent.map((result) => (
                  <li key={result.id}>
                    <button
                      type="button"
                      className="list-row"
                      disabled={!result.url}
                      onClick={async () => {
                        if (!result.url) return
                        const opened = await openLink(result.url)
                        if (opened.status === "error") setNotice(`Couldn't open that. ${opened.error.message}`)
                      }}
                    >
                      <span className="list-title">{result.title}</span>
                      <span className="list-note">
                        {compact(result.impressions)} seen {result.url && <OutIcon />}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </main>

      <footer className="foot">
        <span className="credit">Photograph by {photo.author}</span>
      </footer>

      {open && (
        <Composer
          key={session}
          post={openPost}
          channels={channels}
          statusKind={statusKind}
          now={now}
          onCreated={(id) => setOpen(id)}
          onClose={() => setOpen(null)}
          onNotice={setNotice}
        />
      )}

      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
