import { useMemo } from "react"
import { against, resultsFor, usualFor, withCommas } from "./analytics"
import { OutIcon } from "./icons"
import type { Post, Result } from "./posts"
import { postName, whenText } from "./posts"
import { PostPreview } from "./Previews"
import type { Row } from "./rows"

/**
 * A post that has gone out. There is nothing left to write, so the page turns
 * round: the post as it looks is on the left, and how it did is on the right,
 * one pane for each channel it went to.
 */

const percent = (value: number) => `${value.toFixed(1)}%`

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="figure-cell">
      <span className="tile-label">{label}</span>
      <span className="figure-cell-value">{value}</span>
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

function ChannelResults({ result, results, now, onOpen }: { result: Result; results: readonly Result[]; now: Date; onOpen: (url: string) => void }) {
  const usual = useMemo(() => usualFor(result, results, now), [result, results, now.getDate()])
  const extras: [string, number | undefined][] = [
    ["Clicks", result.clicks],
    ["Reposts", result.reposts],
    ["Shares", result.shares],
  ]
  return (
    <section className="panel result-pane">
      <div className="chart-head">
        <span className="chart-title">{result.channel || result.service || "Results"}</span>
        {result.url && (
          <button type="button" className="composer-link" onClick={() => result.url && onOpen(result.url)}>
            See the post <OutIcon />
          </button>
        )}
      </div>

      <div className="figure-grid">
        <Figure label="Impressions" value={result.hasImpressions ? withCommas(result.impressions) : "–"} />
        <Figure label="Engagement rate" value={result.hasEngagement ? percent(result.engagement) : "–"} />
        <Figure label="Reactions" value={withCommas(result.reactions)} />
        <Figure label="Comments" value={withCommas(result.comments)} />
        {extras.map(([label, value]) => (value ? <Figure key={label} label={label} value={withCommas(value)} /> : null))}
      </div>

      {!result.hasImpressions && <p className="composer-hint">This network doesn't report impressions, so there is no rate either.</p>}

      {usual.posts >= 3 && (usual.impressions !== undefined || usual.engagement !== undefined) && (
        <div className="meters">
          <span className="composer-label">Against your usual</span>
          {result.hasImpressions && usual.impressions !== undefined && <Meter label="Impressions" value={result.impressions} usual={usual.impressions} format={withCommas} />}
          {result.hasEngagement && usual.engagement !== undefined && <Meter label="Engagement rate" value={result.engagement} usual={usual.engagement} format={percent} />}
          <p className="composer-hint">Your usual is the middle post of the {usual.posts} others on this channel in the last 12 months.</p>
        </div>
      )}
    </section>
  )
}

export function Published({
  post,
  results,
  now,
  onOpen,
}: {
  post: Post<Row>
  results: readonly Result[]
  now: Date
  onOpen: (url: string) => void
}) {
  const mine = useMemo(() => resultsFor(post, results), [post, results])
  const channels = post.channels.length ? post.channels : mine.map((result) => result.channel).filter(Boolean)

  return (
    <div className="composer published">
      <section className="composer-looks" aria-label="The post">
        <div className="composer-heading">
          <h1 className="composer-title published-title">{postName(post)}</h1>
          <span className="composer-state">Published</span>
        </div>
        <p className="published-when">{post.sentAt ? `Went out ${whenText(post.sentAt, now)}.` : "It has gone out."} Nothing more to change here.</p>

        <div className="composer-previews published-previews">
          {channels.length === 0 && <p className="composer-quiet">No channel is recorded for this post.</p>}
          {channels.map((channel) => (
            <PostPreview key={channel} channel={channel} copy={post.copy} firstComment={post.firstComment} media={post.media} mediaCount={post.mediaCount} />
          ))}
        </div>

        <div className="composer-foot">
          <button type="button" className="composer-link" onClick={() => void post.row.open()}>
            Open in Notion <OutIcon />
          </button>
          {post.postUrl && (
            <button type="button" className="composer-link" onClick={() => post.postUrl && onOpen(post.postUrl)}>
              See the post <OutIcon />
            </button>
          )}
        </div>
      </section>

      <section className="composer-write published-results" aria-label="How it did">
        <h2 className="composer-label composer-looks-heading">How it did</h2>
        {mine.length === 0 ? (
          <div className="panel">
            <p className="published-none">No figures yet. They appear here after the next analytics sync picks this post up.</p>
          </div>
        ) : (
          mine.map((result) => <ChannelResults key={result.id} result={result} results={results} now={now} onOpen={onOpen} />)
        )}
      </section>
    </div>
  )
}

