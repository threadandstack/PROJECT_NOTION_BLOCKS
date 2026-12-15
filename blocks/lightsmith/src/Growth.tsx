import { useEffect, useMemo, useRef, useState } from "react"
import { withCommas } from "./analytics"
import { SNAPSHOT_LIMIT } from "./config"
import { growthNote, growthOf, shortDay, toSnapshots } from "./snapshots"
import { useRows } from "./rows"

/**
 * A post's growth since it went out: one line, drawn straight on the
 * photograph with no pane and no gridlines, because it has one thing to say.
 * The figures at each end are written out, and the days between are a hover
 * away. Nothing is drawn until there are two days of snapshots to join.
 */

const HEIGHT = 96
const PAD = { top: 12, right: 6, bottom: 8, left: 6 }
const OLDEST_FIRST = [{ key: "capturedAt", direction: "ascending" as const }]

export function GrowthLine({ bufferId }: { bufferId: string }) {
  // Only this post's snapshots are asked for, so a long history never crowds it out.
  const filter = useMemo(() => ({ key: "bufferId", richText: { equals: bufferId } }), [bufferId])
  const query = useRows("snapshots", { filter, sorts: OLDEST_FIRST, limit: SNAPSHOT_LIMIT })
  const growth = useMemo(() => growthOf(toSnapshots(query.rows)), [query.rows])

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
  }, [growth !== undefined])
  const [hover, setHover] = useState<number | null>(null)

  // No snapshots database bound, none taken yet, or only one day's worth: say nothing rather than draw a dot.
  if (!growth) return null

  const { points, measure } = growth
  const last = points[points.length - 1]
  const top = last.value || 1
  const plotWidth = Math.max(0, width - PAD.left - PAD.right)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const x = (index: number) => PAD.left + (points.length === 1 ? 0 : (plotWidth * index) / (points.length - 1))
  const y = (value: number) => PAD.top + plotHeight * (1 - value / top)
  const path = points.map((point, index) => `${index ? "L" : "M"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(" ")
  const shown = hover !== null ? points[hover] : last
  const what = measure === "impressions" ? "Impressions" : "Reactions"
  const note = growthNote(growth)

  return (
    <figure className="growth">
      <figcaption className="growth-head">
        <span className="composer-label">Since it went out</span>
        <span className="growth-now">
          {withCommas(shown.value)} {what.toLowerCase()} · {shortDay(shown.day)}
        </span>
      </figcaption>
      <div
        className="growth-frame"
        ref={frame}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(event) => {
          if (plotWidth <= 0 || points.length < 2) return
          const box = event.currentTarget.getBoundingClientRect()
          const part = (event.clientX - box.left - PAD.left) / plotWidth
          setHover(Math.max(0, Math.min(points.length - 1, Math.round(part * (points.length - 1)))))
        }}
      >
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`${what} since the post went out. The figures are in the table that follows.`}>
            <line className="chart-base" x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} />
            {hover !== null && <line className="chart-cross" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={y(0)} />}
            <path className="chart-line" d={path} pathLength={1} />
            <circle className="chart-dot is-hover" cx={x(hover ?? points.length - 1)} cy={y(shown.value)} r={4.5} />
          </svg>
        )}
      </div>
      <div className="growth-foot">
        <span>{shortDay(points[0].day)}</span>
        {note && <span>{note}</span>}
        <span>{shortDay(last.day)}</span>
      </div>

      <table className="sr-only">
        <caption>{what} since the post went out</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">{what}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.day}>
              <th scope="row">{shortDay(point.day)}</th>
              <td>{withCommas(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
