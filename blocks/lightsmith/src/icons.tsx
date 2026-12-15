import type { Network } from "./posts"
import { NETWORKS, networkOf } from "./posts"
const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const

export function ChevronIcon({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" {...stroke} strokeWidth={1.75}>
      <path d={up ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"} />
    </svg>
  )
}

export function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" {...stroke} strokeWidth={1.7}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  )
}

/** An arrow leaving a box: this opens somewhere else. */
export function OutIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" {...stroke} strokeWidth={1.5}>
      <path d="M6.5 3.5H3.5v9h9v-3M9 3.5h3.5V7M12.2 3.8 7.5 8.5" />
    </svg>
  )
}

/**
 * The page's own set of solid icons, one for each thing it counts. They are
 * drawn on one 20-unit grid with the same rounded corners, filled, not
 * outlined, and take the colour of the words beside them.
 */
const METRICS = {
  // An eye.
  impressions:
    "M10 4C5.6 4 2.4 7.5 1.3 9.4a1.2 1.2 0 0 0 0 1.2C2.4 12.5 5.6 16 10 16s7.6-3.5 8.7-5.4a1.2 1.2 0 0 0 0-1.2C17.6 7.5 14.4 4 10 4Zm0 9.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Zm0-2a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z",
  // Three rising bars.
  engagement:
    "M3.9 10h1.7c.5 0 .9.4.9.9v5.2c0 .5-.4.9-.9.9H3.9a.9.9 0 0 1-.9-.9v-5.2c0-.5.4-.9.9-.9Zm5.25-4h1.7c.5 0 .9.4.9.9v9.2c0 .5-.4.9-.9.9h-1.7a.9.9 0 0 1-.9-.9V6.9c0-.5.4-.9.9-.9Zm5.25-3h1.7c.5 0 .9.4.9.9v12.2c0 .5-.4.9-.9.9h-1.7a.9.9 0 0 1-.9-.9V3.9c0-.5.4-.9.9-.9Z",
  // A heart.
  reactions: "M10 17.3 3.5 10.9a4.2 4.2 0 0 1 5.9-6l.6.6.6-.6a4.2 4.2 0 0 1 5.9 6L10 17.3Z",
  // A speech bubble.
  comments: "M4.5 3h11A2.5 2.5 0 0 1 18 5.5v6a2.5 2.5 0 0 1-2.5 2.5h-5.4l-4.3 3.4a.5.5 0 0 1-.8-.4V14h-.5A2.5 2.5 0 0 1 2 11.5v-6A2.5 2.5 0 0 1 4.5 3Z",
  // A pointer.
  clicks:
    "M4.3 2.8a.6.6 0 0 1 .9-.6l11.5 6.6a.6.6 0 0 1-.1 1.1l-4.5 1.4 2.5 4.4a.6.6 0 0 1-.2.8l-1.6.9a.6.6 0 0 1-.8-.2l-2.5-4.4-3.3 3.4a.6.6 0 0 1-1-.4L4.3 2.8Z",
  // Two arrows chasing each other.
  reposts:
    "M5 4.9h8V2.8c0-.4.4-.6.7-.3l3.5 3.1c.2.2.2.5 0 .7l-3.5 3.1c-.3.3-.7.1-.7-.3V7H7v2.6H5V4.9Zm10 10.2H7v2.1c0 .4-.4.6-.7.3l-3.5-3.1a.5.5 0 0 1 0-.7l3.5-3.1c.3-.3.7-.1.7.3V13h6v-2.6h2v4.7Z",
  // A paper plane.
  shares: "M2.4 8.6 16.8 2.9c.5-.2 1 .3.8.8l-5.8 14a.6.6 0 0 1-1.1 0l-2.5-5.9-5.8-2.1a.6.6 0 0 1 0-1.1Z",
  // A written page.
  posts:
    "M5.5 2h6.1c.3 0 .5.1.7.3l3.4 3.4c.2.2.3.4.3.7v9.1a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 3 15.5v-11A2.5 2.5 0 0 1 5.5 2Zm1 7.4a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-6Zm0 3.1a.75.75 0 0 0 0 1.5h4a.75.75 0 0 0 0-1.5h-4Z",
} as const

export type MetricName = keyof typeof METRICS

/**
 * One solid icon for each kind of section a view is divided into, so a
 * heading can be found by its shape before it is read. Same grid and weight
 * as the metrics, and three of them are the metrics' own shapes.
 */
const SECTIONS = {
  // A warning triangle.
  look: "M8.7 3.25c.58-1 2.02-1 2.6 0l6.5 11.25c.58 1-.14 2.25-1.3 2.25h-13c-1.16 0-1.88-1.25-1.3-2.25L8.7 3.25ZM10 7a.75.75 0 0 0-.75.75v3.5a.75.75 0 0 0 1.5 0v-3.5A.75.75 0 0 0 10 7Zm0 6.25a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z",
  // A light bulb.
  ideas: "M10 2.5a5.5 5.5 0 0 0-3.3 9.9c.34.26.55.63.55 1.03v.32c0 .41.34.75.75.75h4c.41 0 .75-.34.75-.75v-.32c0-.4.21-.77.55-1.03A5.5 5.5 0 0 0 10 2.5ZM8.25 16a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 0-1.5h-3.5Z",
  // A ticked disc.
  done: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Zm3.93 5.63-4.5 4.6a.75.75 0 0 1-1.07 0l-2.27-2.3a.75.75 0 1 1 1.07-1.05l1.73 1.76 3.97-4.06a.75.75 0 1 1 1.07 1.05Z",
  // A flag.
  campaign: "M4.75 2.5a.75.75 0 0 0-.75.75v13.5a.75.75 0 0 0 1.5 0V12h9.3c.62 0 .98-.7.62-1.2L13.5 8l1.92-2.8c.36-.5 0-1.2-.62-1.2H5.5v-.75a.75.75 0 0 0-.75-.75Z",
  // A play button.
  making: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM8.7 6.9a.6.6 0 0 0-.9.52v5.16c0 .46.5.75.9.52l4.4-2.58a.6.6 0 0 0 0-1.04L8.7 6.9Z",
  // A pause button.
  hold: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM7.75 7a.75.75 0 0 0-.75.75v4.5a.75.75 0 0 0 1.5 0v-4.5A.75.75 0 0 0 7.75 7Zm4.5 0a.75.75 0 0 0-.75.75v4.5a.75.75 0 0 0 1.5 0v-4.5a.75.75 0 0 0-.75-.75Z",
  // Three columns of different heights.
  board:
    "M3.5 3h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm5.5 0h2a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm5.5 0h2a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z",
  // A page of a calendar, with its two rings.
  calendar:
    "M6.5 1.75a.75.75 0 0 1 .75.75v1h5.5v-1a.75.75 0 0 1 1.5 0v1H15A2.5 2.5 0 0 1 17.5 6v9a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 15V6A2.5 2.5 0 0 1 5 3.5h.75v-1a.75.75 0 0 1 .75-.75ZM4.5 8.5v6.3c0 .4.3.7.7.7h9.6c.4 0 .7-.3.7-.7V8.5h-11Z",
  out: METRICS.shares,
  draft: METRICS.posts,
  trend: METRICS.engagement,
} as const

export type SectionName = keyof typeof SECTIONS

export function SectionIcon({ name, size = 15 }: { name: SectionName; size?: number }) {
  return (
    <svg className="section-icon" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
      <path d={SECTIONS[name]} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />
    </svg>
  )
}

/** A small arrow that leads on to a fuller view. */
export function GoIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" {...stroke} strokeWidth={1.75}>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  )
}

export function MetricIcon({ name, size = 16 }: { name: MetricName; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      <path d={METRICS[name]} />
    </svg>
  )
}

// ── Networks ─────────────────────────────────────────────────────────────────

/**
 * Where a post has gone, one solid mark a network, in the same manner as the
 * figures' icons: filled, no outlines, the colour of the words beside them.
 */
const NETWORK_MARKS: Record<Network, { box: number; d: string }> = {
  linkedin: {
    box: 20,
    d: "M4 2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM5.2 6.3a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0ZM5.4 8.6h2V15h-2ZM9 8.6h1.9v.9c.4-.6 1.1-1.1 2.1-1.1 1.6 0 2.4 1 2.4 2.8V15h-2v-3.4c0-.9-.3-1.4-1-1.4s-1.4.5-1.4 1.5V15H9Z",
  },
  x: { box: 20, d: "M3 3h3.7l3.6 4.9L14.5 3h2.2l-5.4 6.3L17.4 17h-3.7l-3.9-5.3L5.2 17H3l5.8-6.7Z" },
  bluesky: {
    box: 24,
    d: "M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.05 9.271 7.733 4.308 4.267-4.308 1.172-6.498-2.74-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.828.624-5.79.624-6.478 0-.69-.139-1.861-.902-2.206-.659-.298-1.664-.62-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z",
  },
  threads: { box: 20, d: "M10 2a8 8 0 1 0 0 16a8 8 0 0 0 0-16ZM10 4.2a5.8 5.8 0 1 1 0 11.6a5.8 5.8 0 0 1 0-11.6ZM10 7a3 3 0 1 0 0 6a3 3 0 0 0 0-6Z" },
  instagram: {
    box: 20,
    d: "M6 2h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4ZM6 3.8A2.2 2.2 0 0 0 3.8 6v8A2.2 2.2 0 0 0 6 16.2h8a2.2 2.2 0 0 0 2.2-2.2V6A2.2 2.2 0 0 0 14 3.8ZM10 6.2a3.8 3.8 0 1 0 0 7.6a3.8 3.8 0 0 0 0-7.6ZM10 8a2 2 0 1 1 0 4a2 2 0 0 1 0-4ZM14.3 4.8a.9.9 0 1 0 0 1.8a.9.9 0 0 0 0-1.8Z",
  },
  facebook: {
    box: 20,
    d: "M10 2a8 8 0 1 0 0 16a8 8 0 0 0 0-16ZM10.9 16v-5h1.7l.3-2h-2V7.8c0-.6.2-1 1-1h1.1V5.1c-.2 0-.8-.1-1.6-.1-1.6 0-2.6 1-2.6 2.7V9H7.2v2h1.6v5Z",
  },
  google: { box: 20, d: "M10 2a8 8 0 1 0 8 8V8.8h-8v2.6h5.1A5.4 5.4 0 1 1 13.8 6.2l1.9-1.9A8 8 0 0 0 10 2Z" },
  other: { box: 20, d: "M10 3a7 7 0 1 0 0 14a7 7 0 0 0 0-14Z" },
}

/**
 * One mark for each network the channels belong to, each network once. With
 * `gutter` they sit in a narrow column to the left of a name: the first is
 * nearest the name, more build out to the left, and a third starts a new row.
 */
export function NetworkIcons({ channels, size = 14, gutter = false }: { channels: readonly string[]; size?: number; gutter?: boolean }) {
  const networks = [...new Set(channels.map(networkOf))]
  if (networks.length === 0) return null
  return (
    <span className={gutter ? "networks is-gutter" : "networks"} role="img" aria-label={`Posted to ${networks.map((network) => NETWORKS[network].name).join(", ")}`}>
      {networks.map((network) => (
        <svg key={network} viewBox={`0 0 ${NETWORK_MARKS[network].box} ${NETWORK_MARKS[network].box}`} width={size} height={size} fill="currentColor" fillRule="evenodd" clipRule="evenodd">
          <title>{NETWORKS[network].name}</title>
          <path d={NETWORK_MARKS[network].d} />
        </svg>
      ))}
    </span>
  )
}

/** Two arrows chasing round: step to another photograph. The one outline mark, as on Daybreak. */
export function ShiftIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 6.5A5.2 5.2 0 0 0 3.6 5M3 9.5a5.2 5.2 0 0 0 9.4 1.5" />
      <path d="M3.4 2.6V5h2.4M12.6 13.4V11h-2.4" />
    </svg>
  )
}

// ── A post's circle ──────────────────────────────────────────────────────────

/** Notion's icon colours, lightened so they read on a photograph. */
const ICON_COLOURS: Record<string, string> = {
  gray: "rgba(245, 237, 227, 0.72)",
  lightgray: "rgba(245, 237, 227, 0.72)",
  brown: "#d3b59c",
  yellow: "#ecd58a",
  orange: "#efb485",
  green: "#92d3aa",
  blue: "#8fc3ea",
  purple: "#cbacec",
  pink: "#eeaaca",
  red: "#f0a39b",
}

/**
 * One of Notion's circle icons, drawn here because a page can't load Notion's
 * own icon files: a dashed ring, or a ring with part of it filled. `ring` is
 * what posts.ts reads from the icon's name.
 */
export function CircleIcon({ ring, color }: { ring: "dashed" | "remove" | number; color?: string }) {
  const line = { cx: 10, cy: 10, r: 6.5625, fill: "none", stroke: "currentColor", strokeWidth: 1.875 }
  const turn = typeof ring === "number" ? ring * Math.PI * 2 : 0
  const x = (10 + 5.625 * Math.sin(turn)).toFixed(3)
  const y = (10 - 5.625 * Math.cos(turn)).toFixed(3)
  return (
    <svg className="circle-icon" viewBox="0 0 20 20" width="22" height="22" aria-hidden="true" style={{ color: ICON_COLOURS[color ?? "gray"] ?? ICON_COLOURS.gray }}>
      {ring === "remove" ? (
        <path d="M10 2.5c-4.14 0-7.5 3.36-7.5 7.5s3.36 7.5 7.5 7.5 7.5-3.36 7.5-7.5-3.36-7.5-7.5-7.5m4.063 8.438H5.937V9.062h8.125z" fill="currentColor" />
      ) : ring === "dashed" ? (
        <circle {...line} strokeDasharray="3.9 1.254" strokeDashoffset="1.95" />
      ) : (
        <circle {...line} />
      )}
      {typeof ring === "number" && ring > 0 && <path d={`M10 10V4.375A5.625 5.625 0 ${ring > 0.5 ? 1 : 0} 1 ${x} ${y}Z`} fill="currentColor" />}
    </svg>
  )
}
