/**
 * The page's thinking about social posts, kept free of React and the SDK so it
 * can be tested: which list a post belongs in, what each network will do to
 * its words, and what may be published.
 *
 * Publishing is not done here or anywhere on the page. A separate worker
 * watches the Status column: the page only sets Status to one of the
 * "publish" options, and the worker takes it from there.
 */

// ── Statuses ─────────────────────────────────────────────────────────────────

/**
 * The option names of the Status column. THESE ARE THE ORIGINAL AUTHOR'S:
 * change them to the names your own publishing database uses.
 */
/** An idea is only a name, kept on the scratch pad until it is worth writing. */
export const STATUS_IDEA = "Idea"
export const STATUS_HOLD = "On Hold"
export const DRAFT_STATUSES = [STATUS_IDEA, "Drafting", STATUS_HOLD]
/** What a new post made on the page starts as. */
export const NEW_STATUS = "Drafting"
export const STATUS_SCHEDULED = "Scheduled"
export const STATUS_PUBLISHED = "Published"
export const STATUS_FAILED = "Failed"

export type PublishAction = {
  /** The Status option that asks the worker to do this. */
  status: string
  label: string
  /** Said back before it happens, with the channel count filled in. */
  confirm: string
  needsTime?: boolean
}

/** The ways to send a post, in the order the page offers them. */
export const PUBLISH_ACTIONS: PublishAction[] = [
  { status: "Publish to Queue", label: "Add to queue", confirm: "Add to the queue at the first free slot" },
  { status: "Publish at Time", label: "Schedule", confirm: "Schedule for the time set", needsTime: true },
  { status: "Next Buffer Slot", label: "Next slot", confirm: "Take the next slot, moving the rest back one" },
  { status: "Publish Now", label: "Publish now", confirm: "Publish straight away" },
]

const COMMAND_STATUSES = PUBLISH_ACTIONS.map((action) => action.status)

// ── Posts ────────────────────────────────────────────────────────────────────

export type PostIcon = { name: string; color?: string }

export type PostRow = { id: string; propertiesByKey: Record<string, unknown>; icon?: PostIcon }

export type Post<R extends PostRow = PostRow> = {
  id: string
  title: string
  copy: string
  firstComment: string
  channels: string[]
  status: string
  /** An instant or a day, as Notion gives it. */
  publishAt?: string
  sentAt?: string
  postUrl?: string
  note: string
  /** The first picture attached, if the page is allowed to show it. */
  media?: string
  mediaCount: number
  /** Set by the worker once a post has gone to it; its presence is what stops a second send. */
  handedOver: boolean
  /** The worker's record of where it went: "Channel=id", one to a line. */
  bufferIds: string
  /** The page's Notion icon, when it is one of Notion's own. */
  icon?: PostIcon
  /** The campaign it belongs to in Story Builder, or "" for none. */
  campaign: string
  /** Its place in that campaign, counted from 1. */
  storyOrder?: number
  row: R
}

const text = (value: unknown): string => (typeof value === "string" ? value : "")
const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [])

export function toPosts<R extends PostRow>(rows: readonly R[]): Post<R>[] {
  return rows.map((row) => {
    const p = row.propertiesByKey
    const media = list(p.media)
    return {
      id: row.id,
      title: text(p.title).trim(),
      copy: text(p.copy),
      firstComment: text(p.firstComment),
      channels: list(p.channels),
      status: text(p.status),
      icon: row.icon,
      publishAt: text(p.publishAt) || undefined,
      sentAt: text(p.sentAt) || undefined,
      postUrl: text(p.postUrl) || undefined,
      note: text(p.note),
      media: media[0],
      mediaCount: media.length,
      handedOver: text(p.bufferIds).trim() !== "",
      bufferIds: text(p.bufferIds),
      campaign: text(p.campaign),
      storyOrder: typeof p.storyOrder === "number" && Number.isFinite(p.storyOrder) ? p.storyOrder : undefined,
      row,
    }
  })
}

/** What to call a post in a list: its title, or the start of its words. */
export function postName(post: Pick<Post, "title" | "copy">): string {
  if (post.title) return post.title
  const first = post.copy.trim().split("\n")[0] ?? ""
  if (!first) return "Untitled post"
  return first.length > 64 ? `${first.slice(0, 63).trimEnd()}…` : first
}

/** A post can be rewritten until it has been handed to the worker. */
export function isEditable(post: Pick<Post, "status" | "handedOver">): boolean {
  return DRAFT_STATUSES.includes(post.status) || post.status === "" || (post.status === STATUS_FAILED && !post.handedOver)
}

export type Desk<P extends Post = Post> = {
  /** Being written. */
  drafts: P[]
  /** Asked for or scheduled, soonest first. */
  queued: P[]
  /** Sent back by the worker with a problem. */
  failed: P[]
  /** Out in the world, newest first. */
  published: P[]
}

const byTime = (key: "publishAt" | "sentAt", direction: 1 | -1) => (a: Post, b: Post) =>
  direction * (a[key] ?? "9999").localeCompare(b[key] ?? "9999")

/** Sort the posts onto the desk. Anything with an unfamiliar status counts as a draft, so nothing goes missing. */
export function planDesk<P extends Post>(posts: readonly P[], publishedLimit = 6): Desk<P> {
  const drafts: P[] = []
  const queued: P[] = []
  const failed: P[] = []
  const published: P[] = []
  for (const post of posts) {
    if (post.status === STATUS_PUBLISHED) published.push(post)
    else if (post.status === STATUS_FAILED) failed.push(post)
    else if (post.status === STATUS_SCHEDULED || COMMAND_STATUSES.includes(post.status)) queued.push(post)
    else drafts.push(post)
  }
  queued.sort(byTime("publishAt", 1))
  published.sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""))
  return { drafts, queued, failed, published: published.slice(0, publishedLimit) }
}

export type Board<P extends Post = Post> = {
  /** Only a name so far: the scratch pad. */
  ideas: P[]
  /** Being written. */
  drafts: P[]
  /** Set aside. */
  held: P[]
  /** Asked for or scheduled, soonest first. */
  queued: P[]
  /** Sent back by the worker with a problem. */
  failed: P[]
  /** Out in the world, newest first. All of them. */
  published: P[]
}

/** Sort the posts for the board and the scratch pad. Anything with an unfamiliar status counts as a draft, so nothing goes missing. */
export function planBoard<P extends Post>(posts: readonly P[]): Board<P> {
  const board: Board<P> = { ideas: [], drafts: [], held: [], queued: [], failed: [], published: [] }
  for (const post of posts) {
    if (post.status === STATUS_PUBLISHED) board.published.push(post)
    else if (post.status === STATUS_FAILED) board.failed.push(post)
    else if (post.status === STATUS_SCHEDULED || COMMAND_STATUSES.includes(post.status)) board.queued.push(post)
    else if (post.status === STATUS_IDEA) board.ideas.push(post)
    else if (post.status === STATUS_HOLD) board.held.push(post)
    else board.drafts.push(post)
  }
  board.queued.sort(byTime("publishAt", 1))
  board.published.sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""))
  return board
}

// ── Networks ─────────────────────────────────────────────────────────────────

export type Network = "linkedin" | "x" | "bluesky" | "threads" | "instagram" | "facebook" | "google" | "other"

export type NetworkRules = {
  name: string
  /** The most characters a post may have. */
  limit: number
  /** Roughly where the feed cuts a post off behind "more". Approximate: networks change these. */
  fold: number
  /** Lines shown before the fold, whichever comes first. */
  foldLines: number
  /** Whether a first comment can be posted. */
  firstComment: boolean
  needsMedia?: boolean
}

/** Published limits as of late 2026. The folds are approximations of what a feed shows. */
export const NETWORKS: Record<Network, NetworkRules> = {
  linkedin: { name: "LinkedIn", limit: 3000, fold: 210, foldLines: 3, firstComment: true },
  x: { name: "X", limit: 280, fold: 280, foldLines: 12, firstComment: false },
  bluesky: { name: "Bluesky", limit: 300, fold: 300, foldLines: 12, firstComment: false },
  threads: { name: "Threads", limit: 500, fold: 500, foldLines: 14, firstComment: false },
  instagram: { name: "Instagram", limit: 2200, fold: 125, foldLines: 2, firstComment: true, needsMedia: true },
  facebook: { name: "Facebook", limit: 63206, fold: 480, foldLines: 5, firstComment: true },
  google: { name: "Google Business", limit: 1500, fold: 250, foldLines: 4, firstComment: false },
  other: { name: "Post", limit: 3000, fold: 300, foldLines: 5, firstComment: false },
}

/** The network a channel option belongs to, read from its name: "Company Linkedin (acme)". */
export function networkOf(channel: string): Network {
  const name = channel.toLowerCase()
  if (name.includes("linkedin")) return "linkedin"
  if (name.includes("bluesky") || name.includes("bsky")) return "bluesky"
  if (name.includes("threads")) return "threads"
  if (name.includes("instagram")) return "instagram"
  if (name.includes("facebook")) return "facebook"
  if (name.includes("google")) return "google"
  if (name.includes("twitter") || /(^|[^a-z])x([^a-z]|$)/.test(name)) return "x"
  return "other"
}

/** The account a channel posts as: the part in brackets, without a leading @. */
export function handleOf(channel: string): string {
  const inside = /\(([^)]+)\)/.exec(channel)?.[1] ?? channel
  return inside.trim().replace(/^@/, "")
}

/** How long a network counts a post as. X counts any link as 23 characters. */
export function countFor(network: Network, copy: string): number {
  const length = [...copy].length
  if (network !== "x") return length
  return copy.split(/(https?:\/\/\S+)/).reduce((sum, part) => sum + (/^https?:\/\//.test(part) ? 23 : [...part].length), 0)
}

export type Preview = {
  /** What the feed shows before "more". */
  shown: string
  /** Whether there is more behind the fold. */
  folded: boolean
  count: number
  /** Characters left; negative when the post is too long to send. */
  left: number
  /** Things worth knowing before sending to this network. */
  warnings: string[]
}

/** What a network will do with these words. */
export function preview(network: Network, copy: string, hasMedia: boolean, firstComment = ""): Preview {
  const rules = NETWORKS[network]
  const body = copy.trim()
  const lines = body.split("\n")
  let shown = lines.slice(0, rules.foldLines).join("\n")
  let folded = lines.length > rules.foldLines
  if ([...shown].length > rules.fold) {
    const cut = [...shown].slice(0, rules.fold).join("")
    // Cut at a word, as feeds do, unless that would lose most of the line.
    const space = cut.lastIndexOf(" ")
    shown = (space > rules.fold * 0.6 ? cut.slice(0, space) : cut).trimEnd()
    folded = true
  }
  const count = countFor(network, body)
  const warnings: string[] = []
  if (count > rules.limit) warnings.push(`${count - rules.limit} over ${rules.name}'s limit of ${rules.limit}.`)
  if (rules.needsMedia && !hasMedia) warnings.push(`${rules.name} needs a picture or video.`)
  if (firstComment.trim() && !rules.firstComment) warnings.push(`${rules.name} has no first comment, so it is left off there.`)
  return { shown, folded, count, left: rules.limit - count, warnings }
}

// ── Publishing ───────────────────────────────────────────────────────────────

export type Draft = { copy: string; channels: readonly string[]; publishAt?: string; hasMedia: boolean }

/**
 * Why a post can't be sent this way yet, in words for the page, or nothing
 * when it can. `now` is an ISO instant.
 */
export function blockers(action: PublishAction, draft: Draft, now: string): string[] {
  const reasons: string[] = []
  if (!draft.copy.trim()) reasons.push("Write the post first.")
  if (draft.channels.length === 0) reasons.push("Choose at least one channel.")
  if (action.needsTime) {
    if (!draft.publishAt) reasons.push("Set a time.")
    else if (new Date(draft.publishAt).getTime() <= new Date(now).getTime()) reasons.push("Set a time that hasn't passed.")
  }
  for (const channel of draft.channels) {
    const network = networkOf(channel)
    const look = preview(network, draft.copy, draft.hasMedia)
    if (look.left < 0) reasons.push(`Too long for ${NETWORKS[network].name} by ${-look.left}.`)
    if (NETWORKS[network].needsMedia && !draft.hasMedia) reasons.push(`${NETWORKS[network].name} needs a picture or video: add one in Notion.`)
  }
  return [...new Set(reasons)]
}

/** The sentence said back before a post is sent. */
export function confirmLine(action: PublishAction, channels: number): string {
  return `${action.confirm}, on ${channels} ${channels === 1 ? "channel" : "channels"}?`
}

// ── Times ────────────────────────────────────────────────────────────────────

const pad = (value: number) => String(value).padStart(2, "0")

/** An instant as the value a date-and-time field wants, in the reader's own zone: "2026-12-14T09:30". */
export function toLocalInput(iso: string | undefined): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  // A bare day has no time; offer nine in the morning.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return `${iso}T09:00`
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** A date-and-time field's value as an instant Notion stores. Empty when the field is. */
export function fromLocalInput(value: string): string | undefined {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

/** "Mon 14 Dec, 09:30", or "today, 09:30" and "tomorrow, 09:30". A bare day has no time. */
export function whenText(iso: string | undefined, now: Date): string {
  if (!iso) return ""
  const bare = /^\d{4}-\d{2}-\d{2}$/.test(iso)
  const date = bare ? new Date(`${iso}T12:00`) : new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((dayStart(date) - dayStart(now)) / 86400000)
  const day = days === 0 ? "today" : days === 1 ? "tomorrow" : days === -1 ? "yesterday" : `${DAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`
  return bare ? day : `${day}, ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// ── How posts did ────────────────────────────────────────────────────────────

export type Result = {
  id: string
  title: string
  service: string
  /** The account it went out on. */
  channel: string
  /** Buffer's word for where the post is: "sent" once it is out. */
  status: string
  publishedAt?: string
  impressions: number
  /** 0 when there is no rate; hasEngagement says which. */
  engagement: number
  hasEngagement: boolean
  /** False where the network reports none, which is not the same as nobody seeing it. */
  hasImpressions: boolean
  /** Buffer's id for the post, which ties a result to the post that was written here. */
  bufferId: string
  /** The post's words as the network has them, for a post that was not written here. */
  postText: string
  clicks?: number
  reposts?: number
  shares?: number
  reactions: number
  comments: number
  url?: string
}

const number = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0)

export function toResults(rows: readonly PostRow[]): Result[] {
  return rows.map((row) => {
    const p = row.propertiesByKey
    return {
      id: row.id,
      title: text(p.title).trim() || "Untitled post",
      service: text(p.service),
      channel: text(p.channel),
      status: text(p.status),
      publishedAt: text(p.publishedAt) || undefined,
      impressions: number(p.impressions),
      engagement: number(p.engagement),
      hasEngagement: typeof p.engagement === "number" && Number.isFinite(p.engagement),
      hasImpressions: typeof p.impressions === "number" && Number.isFinite(p.impressions),
      bufferId: text(p.bufferId).trim(),
      postText: text(p.postText),
      clicks: typeof p.clicks === "number" ? p.clicks : undefined,
      reposts: typeof p.reposts === "number" ? p.reposts : undefined,
      shares: typeof p.shares === "number" ? p.shares : undefined,
      reactions: number(p.reactions),
      comments: number(p.comments),
      url: text(p.url) || undefined,
    }
  })
}

export type Summary = { posts: number; impressions: number; engagement: number; best?: Result }

/** The last `days` days of results in one line's worth of numbers. Engagement is the average of each post's rate. */
export function summarise(results: readonly Result[], now: Date, days = 30): Summary {
  const since = now.getTime() - days * 86400000
  const recent = results.filter((result) => result.publishedAt && new Date(result.publishedAt).getTime() >= since)
  const impressions = recent.reduce((sum, result) => sum + result.impressions, 0)
  const rated = recent.filter((result) => result.impressions > 0)
  const engagement = rated.length ? rated.reduce((sum, result) => sum + result.engagement, 0) / rated.length : 0
  const best = [...recent].sort((a, b) => b.impressions - a.impressions)[0]
  return { posts: recent.length, impressions, engagement, best: best && best.impressions > 0 ? best : undefined }
}

/** 1234 as "1.2k", 950 as "950". */
export function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`
  return String(Math.round(value))
}

// ── The scratchpad's steps ──────────────────────────────────────────────────

// ── Moving a card on the board ───────────────────────────────────────────────

/**
 * What dropping a card on a column of the board does. Only two columns can be
 * dropped into: a post is sent from its own screen, where its time and
 * channels are, and it reaches "published" by going out, not by being put there.
 */
export function boardDrop(column: string): { status: string } | { refuse: string } {
  if (column === "drafts") return { status: NEW_STATUS }
  if (column === "held") return { status: STATUS_HOLD }
  if (column === "queued") return { refuse: "Open the post to choose when it goes out." }
  if (column === "published") return { refuse: "A post lands here once it has gone out." }
  return { refuse: "Only a post that didn't send lands here." }
}

/**
 * Whether a card can be moved or deleted from the page. A post already handed
 * to the scheduler can't: changing its row here would not stop it going out.
 */
export const isLoose = isEditable

/** The other columns a card can go to, for the buttons that move it without dragging. */
export function boardMoves(post: Pick<Post, "status" | "handedOver">): { column: string; label: string; status: string }[] {
  if (!isLoose(post)) return []
  return [
    { column: "drafts", label: "To drafting", status: NEW_STATUS },
    { column: "held", label: "To on hold", status: STATUS_HOLD },
  ].filter((move) => move.status !== post.status)
}

/** Posts with a move that Notion hasn't answered yet shown where they were put. */
export function withStatuses<P extends Post>(posts: readonly P[], moved: Readonly<Record<string, string>>): P[] {
  return posts.map((post) => (moved[post.id] && moved[post.id] !== post.status ? { ...post, status: moved[post.id] } : post))
}

/** The moves Notion has now answered: the post's own status has caught up. */
export function settled(posts: readonly Post[], moved: Readonly<Record<string, string>>): string[] {
  return posts.filter((post) => moved[post.id] !== undefined && moved[post.id] === post.status).map((post) => post.id)
}

/**
 * What a post on the scratchpad can be, in the order a press of its circle
 * walks them, and the Notion icon the page gives it at each. The walk never
 * leaves these three: a post is only ever sent from its own screen.
 */
export const SCRATCH_STEPS: readonly { status: string; icon: PostIcon }[] = [
  { status: STATUS_IDEA, icon: { name: "circle-dashed", color: "gray" } },
  { status: NEW_STATUS, icon: { name: "circle-three-eighths", color: "blue" } },
  { status: STATUS_HOLD, icon: { name: "circle-remove", color: "yellow" } },
]

/** The step after this status, round to the first again. */
export function nextStep(status: string): { status: string; icon: PostIcon } {
  const at = SCRATCH_STEPS.findIndex((step) => step.status === status)
  return SCRATCH_STEPS[(at + 1) % SCRATCH_STEPS.length]
}

export function iconFor(status: string): PostIcon | undefined {
  return SCRATCH_STEPS.find((step) => step.status === status)?.icon
}

const FILLS: Record<string, number> = {
  "one-eighth": 1 / 8,
  "one-quarter": 2 / 8,
  quarter: 2 / 8,
  "three-eighths": 3 / 8,
  half: 4 / 8,
  "five-eighths": 5 / 8,
  "three-quarters": 6 / 8,
  "seven-eighths": 7 / 8,
}

/**
 * How one of Notion's circle icons is drawn, read from its name: a dashed
 * ring, a disc with a bar across it, or a ring filled by some part. Nothing for
 * an icon that isn't a circle.
 */
export function ringOf(name: string): "dashed" | "remove" | number | undefined {
  if (name === "circle-dashed") return "dashed"
  if (name === "circle-remove") return "remove"
  if (name === "circle") return 0
  const part = /^circle-(.+)$/.exec(name)?.[1]
  return part !== undefined && part in FILLS ? FILLS[part] : undefined
}

/** The circle a post wears: its own Notion icon if that is a circle, else the one its status stands for. */
export function circleFor(post: { status: string; icon?: PostIcon }): PostIcon {
  if (post.icon && ringOf(post.icon.name) !== undefined) return post.icon
  return iconFor(post.status) ?? SCRATCH_STEPS[0].icon
}
