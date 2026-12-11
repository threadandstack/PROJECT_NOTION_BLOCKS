import { useState } from "react"
import { MockActions } from "./icons"
import type { Network } from "./posts"
import { handleOf, NETWORKS, networkOf, preview } from "./posts"

/**
 * A post as each network will show it: the same words, cut where that
 * network's feed cuts them, with its limit counted. These are likenesses of a
 * feed's layout, drawn plainly; they use no network's logo or artwork, and
 * the cut-off points are approximate.
 */

type Look = {
  /** The word a feed puts after a cut-off post. */
  more: string
  /** Whether the picture sits above the words, as on a photo-first network. */
  mediaFirst?: boolean
  /** Whether the handle is shown with an @. */
  at?: boolean
  /** A line under the name, where a network shows one. */
  under?: string
  actions: number
}

const LOOKS: Record<Network, Look> = {
  linkedin: { more: "…more", under: "Now", actions: 4 },
  x: { more: "Show more", at: true, actions: 5 },
  bluesky: { more: "Show more", at: true, actions: 4 },
  threads: { more: "…more", actions: 4 },
  instagram: { more: "… more", mediaFirst: true, actions: 3 },
  facebook: { more: "See more", under: "Just now", actions: 3 },
  google: { more: "More", under: "Update", actions: 2 },
  other: { more: "…more", actions: 3 },
}

function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "•"
}

/** The channel's own words before its bracket: "Company Linkedin (acme)" is "Company Linkedin". */
function accountName(channel: string): string {
  return channel.replace(/\([^)]*\)/, "").trim() || channel
}

function Media({ url, count }: { url?: string; count: number }) {
  // The page may not be allowed to load the picture; it still says one is attached.
  const [broken, setBroken] = useState(false)
  if (count === 0) return null
  const show = url && !broken
  return (
    <div className="mock-media">
      {show ? <img src={url} alt="" onError={() => setBroken(true)} /> : <span>{count === 1 ? "1 attachment" : `${count} attachments`}</span>}
      {show && count > 1 && <span className="mock-media-count">1 / {count}</span>}
    </div>
  )
}

export function PostPreview({
  channel,
  copy,
  firstComment,
  media,
  mediaCount,
}: {
  channel: string
  copy: string
  firstComment: string
  media?: string
  mediaCount: number
}) {
  const network = networkOf(channel)
  const rules = NETWORKS[network]
  const look = LOOKS[network]
  const result = preview(network, copy, mediaCount > 0, firstComment)
  const handle = handleOf(channel)
  const name = accountName(channel)
  const empty = copy.trim() === ""

  const words = (
    <p className="mock-text">
      {empty ? <span className="mock-placeholder">Your words will appear here.</span> : result.shown}
      {result.folded && <span className="mock-more"> {look.more}</span>}
    </p>
  )

  return (
    <article className={`mock is-${network}`} aria-label={`How this looks on ${rules.name}, as ${name}`}>
      <header className="mock-top">
        <span className="mock-network">{rules.name}</span>
        <span className={result.left < 0 ? "mock-count is-over" : "mock-count"}>
          {result.count} / {rules.limit}
        </span>
      </header>
      <div className="mock-card">
        <div className="mock-head">
          <span className="mock-avatar">{initials(name)}</span>
          <span className="mock-who">
            <span className="mock-name">{name}</span>
            <span className="mock-handle">{look.at ? `@${handle}` : (look.under ?? handle)}</span>
          </span>
        </div>
        {look.mediaFirst && <Media url={media} count={mediaCount} />}
        {words}
        {!look.mediaFirst && <Media url={media} count={mediaCount} />}
        <MockActions count={look.actions} />
        {firstComment.trim() && rules.firstComment && (
          <div className="mock-comment">
            <span className="mock-avatar is-small">{initials(name)}</span>
            <p>{firstComment.trim()}</p>
          </div>
        )}
      </div>
      {result.warnings.map((warning) => (
        <p key={warning} className="mock-warning">
          {warning}
        </p>
      ))}
    </article>
  )
}
