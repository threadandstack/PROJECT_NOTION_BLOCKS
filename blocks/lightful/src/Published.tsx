import type { Seed } from "./Dashboard"
import { useMemo } from "react"
import { against, resultsFor, usualFor, withCommas } from "./analytics"
import { GrowthLine } from "./Growth"
import type { MetricName } from "./icons"
import { MetricIcon, NetworkIcons, OutIcon } from "./icons"
import { Rolling } from "./motion"
import type { Post, Result } from "./posts"
import { NETWORKS, networkOf, postName, whenText } from "./posts"
import { PostPreview } from "./Previews"
import type { Row } from "./rows"

/**
 * A post that has gone out. There is nothing left to write, so the page turns
 * round: the post as it looks is on the left, and how it did is on the right.
 * The figures rest straight on the photograph, with no pane around them, and
 * each channel's figures start level with that channel's likeness.
 */

const percent = (value: number) => `${value.toFixed(1)}%`

function Figure({ icon, label, value }: { icon: MetricName; label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-label">
        <MetricIcon name={icon} />
        {label}
      </span>
      <span className="stat-value">
        <Rolling text={value} />
      </span>
    </div>
  )
}

/**
 * This post against the usual for its channel: a bar for the post, a tick for
 * the usual, and the difference said in words so it isn't read off the bar.
 */
function Meter({ label, value, usual, format }: { label: string; value: number; usual: number; format: (value: number) => string }) {
  const top = Math.max(value, usual) * 1.12 || 1
  return (
    <div className="meter">
      <div className="meter-head">
        <span className="meter-label">{label}</span>
        <span className="meter-verdict">{against(value, usual)}</span>
      </div>
      <div className="meter-track" role="img" aria-label={`${label}: ${format(value)}; your usual is ${format(usual)}.`}>
        <span className="meter-fill" style={{ width: `${(value / top) * 100}%` }} />
        <span className="meter-tick" style={{ left: `${(usual / top) * 100}%` }} />
      </div>
      <div className="meter-foot">
        <span>This post {format(value)}</span>
        <span>Usual {format(usual)}</span>
      </div>
    </div>
  )
}

function ChannelResults({ result, results, now }: { result: Result; results: readonly Result[]; now: Date }) {
  const usual = useMemo(() => usualFor(result, results, now), [result, results, now.getDate()])
  const extras: [MetricName, string, number | undefined][] = [
    ["clicks", "Clicks", result.clicks],
    ["reposts", "Reposts", result.reposts],
    ["shares", "Shares", result.shares],
  ]
  return (
    <>
      <div className="stats">
        <Figure icon="impressions" label="Impressions" value={result.hasImpressions ? withCommas(result.impressions) : "–"} />
        <Figure icon="engagement" label="Engagement rate" value={result.hasEngagement ? percent(result.engagement) : "–"} />
        <Figure icon="reactions" label="Reactions" value={withCommas(result.reactions)} />
        <Figure icon="comments" label="Comments" value={withCommas(result.comments)} />
        {extras.map(([icon, label, value]) => (value ? <Figure key={label} icon={icon} label={label} value={withCommas(value)} /> : null))}
      </div>

      {!result.hasImpressions && <p className="composer-hint">This network doesn't report impressions, so there is no rate either.</p>}

      {/* How it got there: the dated snapshots the analytics worker keeps of this post. */}
      {result.bufferId && <GrowthLine bufferId={result.bufferId} />}

      {usual.posts >= 3 && (usual.impressions !== undefined || usual.engagement !== undefined) && (
        <div className="meters">
          <span className="composer-label">Against your usual</span>
          {result.hasImpressions && usual.impressions !== undefined && <Meter label="Impressions" value={result.impressions} usual={usual.impressions} format={withCommas} />}
          {result.hasEngagement && usual.engagement !== undefined && <Meter label="Engagement rate" value={result.engagement} usual={usual.engagement} format={percent} />}
          <p className="composer-hint">Your usual is the middle post of the {usual.posts} others on this channel in the last 12 months.</p>
        </div>
      )}
    </>
  )
}

/** The result for a channel: the one on that channel, or the only one there is. */
function resultOn(channel: string, mine: readonly Result[], alone: boolean): Result | undefined {
  return mine.find((result) => result.channel === channel) ?? (alone ? mine[0] : mine.find((result) => networkOf(result.channel || result.service) === networkOf(channel)))
}

export function Published({
  post,
  result,
  results,
  now,
  onOpen,
  onBack,
  backLabel = "Back to analytics",
  onAgain,
}: {
  /** The post as written here, when there is one. */
  post?: Post<Row>
  /** A result chosen from the analytics, for a post that was not written here. */
  result?: Result
  results: readonly Result[]
  now: Date
  onOpen: (url: string) => void
  /** Set when the reader came from the analytics or from Sent, to take them back. */
  onBack?: () => void
  backLabel?: string
  /** Start a new draft from this post's words. */
  onAgain?: (seed: Seed) => void
}) {
  const mine = useMemo(() => (post ? resultsFor(post, results) : result ? [result] : []), [post, result, results])
  const fromResult = (entry: Result) => entry.channel || NETWORKS[networkOf(entry.service)].name
  const channels = post?.channels.length ? post.channels : [...new Set(mine.map(fromResult).filter(Boolean))]
  const alone = channels.length === 1 && mine.length === 1
  const name = post ? postName(post) : (result?.title ?? "Untitled post")
  const sentAt = post?.sentAt ?? result?.publishedAt
  // The words as written here, else as the analytics hold them, else at least the post's name.
  const copy = post?.copy || result?.postText || mine[0]?.postText || result?.title || ""
  // No result has any words at all: the page hasn't been let in to that column yet.
  const wordsShut = !post?.copy && results.length > 0 && results.every((entry) => !entry.postText)
  const link = post?.postUrl ?? result?.url

  return (
    <div className="published">
      <header className="published-head">
        <div className="composer-heading">
          <NetworkIcons channels={channels} size={18} />
          <h1 className="composer-title published-title">{name}</h1>
          <span className="composer-state">Published</span>
          {onBack && (
            <button type="button" className="chip published-back" onClick={onBack}>
              {backLabel}
            </button>
          )}
          {onAgain && copy && (
            <button type="button" className="chip" onClick={() => onAgain({ copy, channels, firstComment: post?.firstComment ?? "" })}>
              Use again
            </button>
          )}
        </div>
        <p className="published-when">{sentAt ? `Went out ${whenText(sentAt, now)}.` : "It has gone out."}</p>
      </header>

      {channels.length === 0 && <p className="composer-quiet">No channel is recorded for this post.</p>}
      {wordsShut && (
        <p className="published-when">
          Only this post's name can be shown. Its words are in the analytics' Post Text column, which this page can't read yet: approve access again on this page in Notion.
        </p>
      )}

      {/* One row a channel, so each channel's figures start level with its likeness. */}
      {channels.map((channel) => {
        const found = resultOn(channel, mine, alone)
        return (
          <section key={channel} className="published-row" aria-label={NETWORKS[networkOf(channel)].name}>
            <div className="published-look">
              <PostPreview channel={channel} copy={copy} firstComment={post?.firstComment ?? ""} media={post?.media} mediaCount={post?.mediaCount ?? 0} />
            </div>
            <div className="published-did">
              <div className="mock-top">
                <span>How it did</span>
                {(found?.url ?? link) && (
                  <button type="button" className="composer-link" onClick={() => onOpen((found?.url ?? link) as string)}>
                    See the post <OutIcon />
                  </button>
                )}
              </div>
              {found ? (
                <ChannelResults result={found} results={results} now={now} />
              ) : (
                <p className="published-none">No figures yet. They appear here after the next analytics sync picks this post up.</p>
              )}
            </div>
          </section>
        )
      })}

      {post && (
        <div className="composer-foot">
          <button type="button" className="composer-link" onClick={() => void post.row.open()}>
            Open in Notion <OutIcon />
          </button>
        </div>
      )}
    </div>
  )
}
