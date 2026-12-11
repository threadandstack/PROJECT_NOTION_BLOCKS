import type { ReactNode } from "react"
import { useState } from "react"
import { Logo } from "./Logo"
import type { Network } from "./posts"
import { handleOf, NETWORKS, networkOf, preview } from "./posts"
import type { Profile } from "./profiles"
import { profileFor } from "./profiles"

/**
 * A post as each network will show it: laid out the way that network's feed
 * lays a post out, in its dark colours, with the name, handle and picture the
 * channel really posts as (see profiles.ts). The words are cut where the feed
 * cuts them, and the limit is counted. The small action marks are drawn here
 * in each feed's manner; no network's logo or artwork is used, and the
 * cut-off points are approximate.
 */

// ── The marks under a post ───────────────────────────────────────────────────

const MARKS = {
  reply: "M4 4.5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H9.5L6 16.5v-3H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z",
  repost: "M4.5 9V7.5a2 2 0 0 1 2-2H15m0 0-2.4-2.4M15 5.5l-2.4 2.4M15.5 11v1.5a2 2 0 0 1-2 2H5m0 0 2.4 2.4M5 14.5l2.4-2.4",
  heart: "M10 16.5S3.5 12.6 3.5 8.2A3.4 3.4 0 0 1 10 6.7a3.4 3.4 0 0 1 6.5 1.5c0 4.4-6.5 8.3-6.5 8.3Z",
  thumb: "M7 9l3-5.5c1.2 0 2 .9 1.8 2.1L11.4 8H15a1.5 1.5 0 0 1 1.5 1.8l-1 5A1.5 1.5 0 0 1 14 16H7M7 9v7M7 9H4.5v7H7",
  send: "M17 3 9.2 10.8M17 3l-5 14-2.8-6.2L3 8l14-5Z",
  views: "M5 16v-5M10 16V4M15 16V8",
  bookmark: "M6 3.5h8v13l-4-3-4 3v-13Z",
  share: "M10 12.5V3m0 0L6.5 6.5M10 3l3.5 3.5M4 12v4h12v-4",
  forward: "M11 5.5 16.5 10 11 14.5V11.8c-4 0-6.2 1.2-7.5 3.7C3.5 11 6 8.3 11 8.2V5.5Z",
} as const

type Mark = keyof typeof MARKS

function MarkIcon({ mark, size = 18 }: { mark: Mark; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={MARKS[mark]} />
    </svg>
  )
}

function Dots() {
  return (
    <svg className="mock-dots" viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true">
      <circle cx="4.5" cy="10" r="1.4" />
      <circle cx="10" cy="10" r="1.4" />
      <circle cx="15.5" cy="10" r="1.4" />
    </svg>
  )
}

function Globe() {
  return (
    <svg className="mock-globe" viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <path d="M3 10h14M10 3c2.4 2.3 2.4 11.7 0 14M10 3c-2.4 2.3-2.4 11.7 0 14" />
    </svg>
  )
}

/** A row of marks, each with a word beside it or nothing, as the feed has it. */
function Actions({ marks, labels, spread }: { marks: readonly Mark[]; labels?: readonly string[]; spread?: boolean }) {
  return (
    <div className={spread ? "mock-actions is-spread" : "mock-actions"} aria-hidden="true">
      {marks.map((mark, index) => (
        <span key={mark} className="mock-action">
          <MarkIcon mark={mark} />
          {labels?.[index] && <span>{labels[index]}</span>}
        </span>
      ))}
    </div>
  )
}

// ── The parts of a post ──────────────────────────────────────────────────────

function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "•"
}

/** The channel's own words before its bracket: "Company Linkedin (acme)" is "Company Linkedin". */
function accountName(channel: string): string {
  return channel.replace(/\([^)]*\)/, "").trim() || channel
}

function Avatar({ profile, name, size, square }: { profile?: Profile; name: string; size: number; square?: boolean }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.34) }
  const className = square ? "mock-avatar is-square" : "mock-avatar"
  if (profile?.avatar) return <img className={className} style={style} src={profile.avatar} alt="" />
  if (profile?.logo) {
    return (
      <span className={`${className} is-logo`} style={style}>
        <Logo className="mock-avatar-logo" />
      </span>
    )
  }
  return (
    <span className={className} style={style}>
      {initials(name)}
    </span>
  )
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

type Parts = {
  network: Network
  profile?: Profile
  name: string
  handle: string
  words: ReactNode
  media: ReactNode
  comment?: string
}

/** Name over a quiet line, beside the picture: LinkedIn, Facebook and Google lay a post's head out this way. */
function StackedHead({ parts, size, under, square }: { parts: Parts; size: number; under: ReactNode; square?: boolean }) {
  return (
    <div className="mock-head">
      <Avatar profile={parts.profile} name={parts.name} size={size} square={square} />
      <span className="mock-who">
        <span className="mock-name">{parts.name}</span>
        <span className="mock-under">{under}</span>
      </span>
      <Dots />
    </div>
  )
}

/** The picture in a column of its own with everything else beside it: X, Bluesky and Threads. */
function Threaded({ parts, size, top, actions }: { parts: Parts; size: number; top: ReactNode; actions: ReactNode }) {
  return (
    <div className="mock-threaded">
      <Avatar profile={parts.profile} name={parts.name} size={size} />
      <div className="mock-column">
        <div className="mock-line">
          {top}
          <Dots />
        </div>
        {parts.words}
        {parts.media}
        {actions}
      </div>
    </div>
  )
}

function Comment({ parts }: { parts: Parts }) {
  if (!parts.comment) return null
  return (
    <div className="mock-comment">
      <Avatar profile={parts.profile} name={parts.name} size={28} square={parts.network === "linkedin" && parts.profile?.company} />
      <div className="mock-comment-body">
        <span className="mock-name">{parts.name}</span>
        <p>{parts.comment}</p>
      </div>
    </div>
  )
}

function layout(parts: Parts): ReactNode {
  const at = `@${parts.handle}`
  switch (parts.network) {
    case "linkedin":
      return (
        <>
          <StackedHead
            parts={parts}
            size={44}
            square={parts.profile?.company}
            under={
              <>
                Now · <Globe />
              </>
            }
          />
          {parts.words}
          {parts.media}
          <Actions marks={["thumb", "reply", "repost", "send"]} labels={["Like", "Comment", "Repost", "Send"]} spread />
          <Comment parts={parts} />
        </>
      )
    case "x":
      return (
        <Threaded
          parts={parts}
          size={40}
          top={
            <>
              <span className="mock-name">{parts.name}</span>
              <span className="mock-handle">{at} · now</span>
            </>
          }
          actions={<Actions marks={["reply", "repost", "heart", "views", "bookmark", "share"]} spread />}
        />
      )
    case "bluesky":
      return (
        <Threaded
          parts={parts}
          size={42}
          top={
            <>
              <span className="mock-name">{parts.name}</span>
              <span className="mock-handle">{at} · now</span>
            </>
          }
          actions={<Actions marks={["reply", "repost", "heart"]} spread />}
        />
      )
    case "threads":
      return (
        <Threaded
          parts={parts}
          size={36}
          top={
            <>
              <span className="mock-name">{parts.handle}</span>
              <span className="mock-handle">now</span>
            </>
          }
          actions={<Actions marks={["heart", "reply", "repost", "send"]} />}
        />
      )
    case "instagram":
      return (
        <>
          <div className="mock-head">
            <Avatar profile={parts.profile} name={parts.name} size={32} />
            <span className="mock-who">
              <span className="mock-name">{parts.handle}</span>
            </span>
            <Dots />
          </div>
          {parts.media}
          <div className="mock-actions is-split" aria-hidden="true">
            <span className="mock-action">
              <MarkIcon mark="heart" size={22} />
            </span>
            <span className="mock-action">
              <MarkIcon mark="reply" size={22} />
            </span>
            <span className="mock-action">
              <MarkIcon mark="send" size={22} />
            </span>
            <span className="mock-action is-end">
              <MarkIcon mark="bookmark" size={22} />
            </span>
          </div>
          <div className="mock-caption">
            <span className="mock-name">{parts.handle}</span>
            {parts.words}
          </div>
          <Comment parts={parts} />
        </>
      )
    case "facebook":
      return (
        <>
          <StackedHead
            parts={parts}
            size={40}
            under={
              <>
                Just now · <Globe />
              </>
            }
          />
          {parts.words}
          {parts.media}
          <Actions marks={["thumb", "reply", "forward"]} labels={["Like", "Comment", "Share"]} spread />
          <Comment parts={parts} />
        </>
      )
    case "google":
      return (
        <>
          <StackedHead parts={parts} size={40} under="Just now" />
          {parts.media}
          {parts.words}
        </>
      )
    default:
      return (
        <>
          <StackedHead parts={parts} size={40} under={parts.handle} />
          {parts.words}
          {parts.media}
        </>
      )
  }
}

/** The word each feed puts after a post it has cut short. */
const MORE: Record<Network, string> = {
  linkedin: "…more",
  x: "Show more",
  bluesky: "Show more",
  threads: "…more",
  instagram: "… more",
  facebook: "See more",
  google: "More",
  other: "…more",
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
  const result = preview(network, copy, mediaCount > 0, firstComment)
  const ownHandle = handleOf(channel)
  const profile = profileFor(network, ownHandle)
  const name = profile?.name ?? accountName(channel)
  const handle = profile?.handle ?? ownHandle
  const empty = copy.trim() === ""

  const words = (
    <p className="mock-text">
      {empty ? <span className="mock-placeholder">Your words will appear here.</span> : result.shown}
      {result.folded && <span className="mock-more"> {MORE[network]}</span>}
    </p>
  )

  return (
    <article className={`mock is-${network}`} aria-label={`How this looks on ${rules.name}, as ${name}`}>
      <header className="mock-top">
        <span className="mock-network">
          {rules.name} · {name}
        </span>
        <span className={result.left < 0 ? "mock-count is-over" : "mock-count"}>
          {result.count} / {rules.limit}
        </span>
      </header>
      <div className="mock-card">
        {layout({
          network,
          profile,
          name,
          handle,
          words,
          media: <Media url={media} count={mediaCount} />,
          comment: firstComment.trim() && rules.firstComment ? firstComment.trim() : undefined,
        })}
      </div>
      {result.warnings.map((warning) => (
        <p key={warning} className="mock-warning">
          {warning}
        </p>
      ))}
    </article>
  )
}
