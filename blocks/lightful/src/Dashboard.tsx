import type { ReactNode } from "react"
import { useEffect, useMemo, useRef, useState } from "react"
import type { MonthPoint } from "./analytics"
import { byChannel, dayText, niceScale, totals, withCommas } from "./analytics"
import { ENGAGEMENT_MARKS, IMPRESSION_MARKS } from "./config"
import type { MetricName } from "./icons"
import { MetricIcon, NetworkIcons } from "./icons"
import type { Measure, PeriodKey } from "./periods"
import { campaignsOf, channelsOf, linker, moved, movedRate, narrow, PERIODS, periodOf, pointsFor, ranked, RANKS, rankValue, spansOf, within } from "./periods"
import { Rolling } from "./motion"
import type { Post, Result } from "./posts"
import { compact } from "./posts"
import type { Row } from "./rows"

/**
 * The analytics view: the same figures as the Social Analytics Dashboard in
 * Notion, drawn in this page's look. Each chart has one job and one colour;
 * the numbers themselves are read from the axis, the hover card and the table
 * beneath each chart that screen readers get.
 */

/** A reference level on a chart: where "normal" and "target" sit. */
export type Mark = { value: number; label: string }

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const measure = () => setWidth(node.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

const HEIGHT = 250
const PAD = { top: 18, right: 14, bottom: 28, left: 46 }

/** A top-rounded column from the baseline. */
function columnPath(x: number, y: number, width: number, height: number): string {
  const radius = Math.min(4, width / 2, height)
  return `M${x},${y + height} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + width - radius} Q${x + width},${y} ${x + width},${y + radius} V${y + height} Z`
}

function MonthChart({
  title,
  note,
  months,
  kind,
  value,
  format,
  axis,
  marks = [],
  detail,
  column,
  each,
}: {
  title: string
  note: string
  months: readonly MonthPoint[]
  kind: "line" | "column"
  value: (month: MonthPoint) => number | undefined
  /** A value in full, for the hover card and the table. */
  format: (value: number) => string
  /** A value on the axis. */
  axis: (value: number) => string
  marks?: readonly Mark[]
  /** Extra lines for the hover card. */
  detail?: (month: MonthPoint) => ReactNode
  /** The table's heading for the value. */
  column: string
  /** What one point is: a day, a week or a month. */
  each: string
}) {
  const [frame, width] = useWidth()
  const [hover, setHover] = useState<number | null>(null)

  const values = months.map(value)
  const top = Math.max(0, ...values.map((entry) => entry ?? 0), ...marks.map((mark) => mark.value))
  const scale = niceScale(top)
  const plotWidth = Math.max(0, width - PAD.left - PAD.right)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const band = months.length ? plotWidth / months.length : 0
  const x = (index: number) => PAD.left + band * (index + 0.5)
  const y = (entry: number) => PAD.top + plotHeight * (1 - entry / scale.max)
  // Leave out labels until the ones that remain have room.
  const every = band > 0 ? Math.max(1, Math.ceil(42 / band)) : 1
  const peak = values.reduce<number | null>((best, entry, index) => (entry !== undefined && entry > 0 && (best === null || entry > (values[best] ?? 0)) ? index : best), null)

  // A line breaks where a month has no value, instead of dropping to zero.
  const runs: string[] = []
  let run: string[] = []
  values.forEach((entry, index) => {
    if (entry === undefined) {
      if (run.length) runs.push(run.join(" "))
      run = []
    } else run.push(`${run.length ? "L" : "M"}${x(index).toFixed(1)},${y(entry).toFixed(1)}`)
  })
  if (run.length) runs.push(run.join(" "))

  const barWidth = Math.min(24, band * 0.62)
  const hovered = hover !== null ? months[hover] : undefined
  const hoveredValue = hover !== null ? values[hover] : undefined

  return (
    <figure className="chart">
      <figcaption className="sr-only">
        {title}, {note.toLowerCase()}
      </figcaption>
      <div className="chart-frame" ref={frame} onPointerLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`${title}, ${note.toLowerCase()}. The figures are in the table that follows.`}>
            {scale.ticks.map((tick) => (
              <g key={tick}>
                <line className={tick === 0 ? "chart-base" : "chart-grid"} x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} />
                <text className="chart-tick" x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                  {axis(tick)}
                </text>
              </g>
            ))}
            {months.map((month, index) =>
              index % every === (months.length - 1) % every ? (
                <text key={month.key} className="chart-tick" x={x(index)} y={HEIGHT - 8} textAnchor="middle">
                  {month.label}
                </text>
              ) : null
            )}

            {kind === "column" &&
              values.map((entry, index) =>
                entry ? (
                  <path
                    key={months[index].key}
                    className={hover === index ? "chart-bar is-hover" : "chart-bar"}
                    style={{ animationDelay: `${index * 10}ms` }}
                    d={columnPath(x(index) - barWidth / 2, y(entry), barWidth, y(0) - y(entry))}
                  />
                ) : null
              )}

            {marks.map((mark) => (
              <g key={mark.label}>
                <line className="chart-mark" x1={PAD.left} x2={width - PAD.right} y1={y(mark.value)} y2={y(mark.value)} />
                <text className="chart-mark-label" x={width - PAD.right} y={y(mark.value) - 5} textAnchor="end">
                  {mark.label}
                </text>
              </g>
            ))}

            {hover !== null && kind === "line" && <line className="chart-cross" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={y(0)} />}

            {kind === "line" && (
              <>
                {runs.map((path) => (
                  <path key={path} className="chart-line" d={path} pathLength={1} />
                ))}
                {values.map((entry, index) =>
                  entry === undefined ? null : (
                    <circle
                      key={months[index].key}
                      className={hover === index ? "chart-dot is-hover" : "chart-dot"}
                      style={{ animationDelay: `${180 + index * 10}ms` }}
                      cx={x(index)}
                      cy={y(entry)}
                      r={hover === index ? 5.5 : 4}
                    />
                  )
                )}
              </>
            )}

            {/* One label, on the highest month; the rest are a hover away. */}
            {peak !== null && hover === null && (
              <text className="chart-peak" x={x(peak)} y={y(values[peak] ?? 0) - 10} textAnchor={peak === 0 ? "start" : peak === months.length - 1 ? "end" : "middle"}>
                {format(values[peak] ?? 0)}
              </text>
            )}

            {months.map((month, index) => (
              <rect
                key={month.key}
                className="chart-hit"
                x={PAD.left + band * index}
                y={PAD.top}
                width={band}
                height={plotHeight + PAD.bottom}
                onPointerEnter={() => setHover(index)}
                onPointerDown={() => setHover(index)}
              />
            ))}
          </svg>
        )}

        {hovered && hover !== null && (
          <div
            className="chart-card"
            style={{ left: Math.min(Math.max(x(hover), 96), Math.max(96, width - 96)) }}
            role="status"
          >
            <span className="chart-card-when">
              {hovered.name}
              {hovered.current && " so far"}
            </span>
            <span className="chart-card-value">{hoveredValue === undefined ? "No figures" : format(hoveredValue)}</span>
            {detail?.(hovered)}
          </div>
        )}
      </div>

      <table className="sr-only">
        <caption>
          {title}, {note.toLowerCase()}
        </caption>
        <thead>
          <tr>
            <th scope="col">{each}</th>
            <th scope="col">{column}</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month, index) => (
            <tr key={month.key}>
              <th scope="row">{month.name}</th>
              <td>{values[index] === undefined ? "No figures" : format(values[index] ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

const percent = (value: number) => `${value.toFixed(1)}%`

/** How many of the best posts show before "Show all". */
const TOP_SHOWN = 5

/** Below these, a change is given as a plain difference: a percentage of a handful misleads. */
const FLOOR = { impressions: 100, posts: 10 }

/** What a post can be started again from. */
export type Seed = { copy: string; channels: string[]; firstComment: string; /** A day and time, as a date-and-time field holds it. */ publishAt?: string }

/**
 * A figure that is also the switch for the chart beneath it: press the
 * number to see it across the period. Under it, how it moved against the
 * period before, in words.
 */
function Figure({ icon, label, value, change, on, onPick }: { icon: MetricName; label: string; value: string; change: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" className={on ? "tile is-on" : "tile"} aria-pressed={on} onClick={onPick}>
      <span className="tile-label">
        <MetricIcon name={icon} />
        {label}
      </span>
      <span className="tile-value">
        <Rolling text={value} />
      </span>
      {change && <span className="tile-change">{change}</span>}
    </button>
  )
}

export function Dashboard({
  results,
  posts,
  now,
  partial,
  quiet,
  onPick,
  onAgain,
}: {
  results: readonly Result[]
  /** The posts written here: they tie a result to its campaign, its picture and its channels. */
  posts: readonly Post<Row>[]
  now: Date
  /** True when Notion has more rows than the page was given. */
  partial: boolean
  /** Said in place of the figures while they are on their way, or can't be read (states.ts). */
  quiet: string | null
  /** A post was chosen from the list: show it with its own results. */
  onPick: (result: Result) => void
  /** Start a new draft from a post that has gone out. */
  onAgain: (seed: Seed) => void
}) {
  const [periodKey, setPeriodKey] = useState<PeriodKey>("12m")
  const [channel, setChannel] = useState("")
  const [campaign, setCampaign] = useState("")
  const [measure, setMeasure] = useState<Measure>("impressions")
  const [everyPost, setEveryPost] = useState(false)
  const period = periodOf(periodKey)
  const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`

  const channelNames = useMemo(() => channelsOf(results), [results])
  const campaignNames = useMemo(() => campaignsOf(results, posts), [results, posts])
  const find = useMemo(() => linker(posts), [posts])
  // A channel or campaign that has since gone is not held on to.
  const onChannel = channelNames.includes(channel) ? channel : ""
  const onCampaign = campaignNames.includes(campaign) ? campaign : ""
  const narrowed = useMemo(() => narrow(results, posts, onChannel, onCampaign), [results, posts, onChannel, onCampaign])

  // One period for the whole view: the spans the chart draws, and the same number of them before.
  const spans = useMemo(() => spansOf(periodKey, now), [periodKey, dayKey])
  const points = useMemo(() => pointsFor(narrowed, spans), [narrowed, spans])
  const inPeriod = useMemo(() => within(narrowed, spans), [narrowed, spans])
  const earlier = useMemo(() => within(narrowed, spansOf(periodKey, now, 1)), [narrowed, periodKey, dayKey])
  const all = useMemo(() => totals(inPeriod), [inPeriod])
  const was = useMemo(() => totals(earlier), [earlier])
  const channels = useMemo(() => byChannel(inPeriod), [inPeriod])
  const best = useMemo(() => ranked(inPeriod, measure), [inPeriod, measure])
  const mostPosts = Math.max(1, ...channels.map((share) => share.posts))
  const shown = everyPost ? best : best.slice(0, TOP_SHOWN)
  const compared = was.posts > 0
  const rank = RANKS[measure]
  const figureOf = (result: Result) =>
    measure === "impressions" ? withCommas(result.impressions) : measure === "engagement" ? percent(result.engagement) : withCommas(rankValue(result, measure))

  return (
    <div className="dash">
      <header className="dash-head">
        <h1 className="dash-title">Analytics</h1>
        {results.length > 0 && (
          <div className="ways" role="group" aria-label="The period the figures cover">
            {PERIODS.map((option) => (
              <button key={option.key} type="button" className={option.key === periodKey ? "way is-on" : "way"} aria-pressed={option.key === periodKey} onClick={() => setPeriodKey(option.key)}>
                {option.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {results.length === 0 ? (
        <p className="dash-quiet">{quiet ?? "No results yet. They appear here once published posts have figures."}</p>
      ) : (
        <>
          <div className="dash-said">
            <span className="dash-period">
              {period.said}
              {compared && `, against ${period.before}`}
            </span>
            {(channelNames.length > 1 || campaignNames.length > 0) && (
              <span className="dash-narrow">
                {channelNames.length > 1 && (
                  <select className="narrow" aria-label="Channel" value={onChannel} onChange={(event) => setChannel(event.target.value)}>
                    <option value="">All channels</option>
                    {channelNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
                {campaignNames.length > 0 && (
                  <select className="narrow" aria-label="Campaign" value={onCampaign} onChange={(event) => setCampaign(event.target.value)}>
                    <option value="">All campaigns</option>
                    {campaignNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </span>
            )}
          </div>

          <section className="tiles" role="group" aria-label="Choose the figure the chart shows">
            <Figure
              icon="impressions"
              label="Impressions"
              value={withCommas(all.impressions)}
              change={moved(all.impressions, was.impressions, FLOOR.impressions)}
              on={measure === "impressions"}
              onPick={() => setMeasure("impressions")}
            />
            <Figure
              icon="engagement"
              label="Engagement"
              value={all.engagement === undefined ? "–" : percent(all.engagement)}
              change={movedRate(all.engagement, was.engagement)}
              on={measure === "engagement"}
              onPick={() => setMeasure("engagement")}
            />
            <Figure icon="posts" label="Posts" value={withCommas(all.posts)} change={moved(all.posts, was.posts, FLOOR.posts)} on={measure === "posts"} onPick={() => setMeasure("posts")} />
          </section>

          <section className="panel" key={`${measure}-${periodKey}`}>
            {measure === "impressions" && (
              <MonthChart
                title={`Impressions by ${period.each.toLowerCase()}`}
                note={period.said}
                months={points}
                kind={periodKey === "30d" ? "column" : "line"}
                value={(point) => point.impressions}
                format={withCommas}
                axis={compact}
                marks={periodKey === "12m" && !onChannel && !onCampaign ? IMPRESSION_MARKS : []}
                column="Impressions"
                each={period.each}
                detail={(point) =>
                  point.channels.filter((share) => share.impressions > 0).length > 1 ? (
                    <span className="chart-card-rows">
                      {point.channels
                        .filter((share) => share.impressions > 0)
                        .slice(0, 4)
                        .map((share) => (
                          <span key={share.name} className="chart-card-row">
                            <span>{share.name}</span>
                            <span>{withCommas(share.impressions)}</span>
                          </span>
                        ))}
                    </span>
                  ) : null
                }
              />
            )}
            {measure === "engagement" && (
              <MonthChart
                title={`Engagement rate by ${period.each.toLowerCase()}`}
                note={period.said}
                months={points}
                kind="line"
                value={(point) => point.engagement}
                format={percent}
                axis={(value) => `${value}%`}
                marks={periodKey === "12m" ? ENGAGEMENT_MARKS : []}
                column="Average engagement rate"
                each={period.each}
                detail={(point) => <span className="chart-card-sub">{point.posts === 1 ? "1 post" : `${point.posts} posts`}</span>}
              />
            )}
            {measure === "posts" && (
              <MonthChart
                title={`Posts by ${period.each.toLowerCase()}`}
                note={period.said}
                months={points}
                kind="column"
                value={(point) => point.posts}
                format={(value) => (value === 1 ? "1 post" : `${withCommas(value)} posts`)}
                axis={String}
                column="Posts"
                each={period.each}
              />
            )}
          </section>

          <section className="best" aria-labelledby="best-title">
            <h2 className="chart-title" id="best-title">
              <MetricIcon name={measure === "posts" ? "reactions" : measure} />
              {rank.title}
            </h2>
            {best.length === 0 ? (
              <p className="dash-quiet">Nothing to rank in this period yet.</p>
            ) : (
              <>
                <ol className="best-list">
                  {shown.map((result, place) => {
                    const post = find(result)
                    const words = (post?.copy || result.postText || result.title).trim()
                    return (
                      <li key={result.id} className="best-card">
                        <button type="button" className="best-open" onClick={() => onPick(result)} aria-label={`Number ${place + 1}: ${words.slice(0, 80)}`}>
                          <span className="best-top">
                            <span className="best-place">{place + 1}</span>
                            <span className="best-figure">
                              {figureOf(result)} <span className="best-unit">{rank.unit}</span>
                            </span>
                          </span>
                          <span className="best-body">
                            <span className="best-words">{words}</span>
                            {post?.media && <img className="best-thumb" src={post.media} alt="" loading="lazy" />}
                          </span>
                          <span className="best-meta">
                            <NetworkIcons channels={[result.channel || result.service]} />
                            {dayText(result.publishedAt)}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="again"
                          onClick={() => onAgain({ copy: words, channels: post?.channels ?? [result.channel], firstComment: post?.firstComment ?? "" })}
                          aria-label={`Use again: ${words.slice(0, 60)}`}
                        >
                          <MetricIcon name="reposts" size={14} />
                          Use again
                        </button>
                      </li>
                    )
                  })}
                </ol>
                {best.length > TOP_SHOWN && (
                  <button type="button" className="dash-more" aria-expanded={everyPost} onClick={() => setEveryPost(!everyPost)}>
                    {everyPost ? "Show fewer" : `Show all ${best.length}`}
                  </button>
                )}
              </>
            )}
          </section>

          {channels.length > 1 && (
            <section className="panel">
              <h2 className="chart-title">
                <MetricIcon name="posts" />
                Posts by channel
              </h2>
              <ul className="bars">
                {channels.map((share) => (
                  <li key={share.name} className="bar-row">
                    <span className="bar-name">
                      <NetworkIcons channels={[share.name]} />
                      {share.name.replace(/\([^)]*\)/, "").trim()}
                    </span>
                    <span className="bar-track" aria-hidden="true">
                      <span className="bar-fill" style={{ width: `${(share.posts / mostPosts) * 100}%` }} />
                    </span>
                    <span className="bar-value">{withCommas(share.posts)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {partial && <p className="dash-foot">Notion holds more posts than this page can read at once, so the oldest are left out.</p>}
        </>
      )}
    </div>
  )
}
