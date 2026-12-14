/**
 * Story Builder's thinking: posts gathered into campaigns and kept in the
 * order they are meant to be read. No React and no SDK in here, so it can be
 * tested.
 *
 * A campaign is nothing more than a name shared by its posts (a select
 * column), and a post's place in it is a number (a number column). Both live
 * on the post's own row, so the order survives outside this page and can be
 * sorted by in Notion.
 */

export type StoryPost = {
  id: string
  campaign: string
  storyOrder?: number
  publishAt?: string
  sentAt?: string
}

export type Story<P extends StoryPost = StoryPost> = { name: string; posts: P[] }

const when = (post: StoryPost) => post.sentAt ?? post.publishAt ?? "9999"

/** A campaign's reading order: by its number, then by when it goes out, so a post nobody has placed yet falls in by date. */
function inOrder<P extends StoryPost>(posts: readonly P[]): P[] {
  return [...posts].sort((one, other) => (one.storyOrder ?? Infinity) - (other.storyOrder ?? Infinity) || when(one).localeCompare(when(other)) || one.id.localeCompare(other.id))
}

/**
 * The campaigns, by name, each in its reading order. `named` adds campaigns
 * that have a name but no post yet, which is how a new one starts.
 */
export function storiesOf<P extends StoryPost>(posts: readonly P[], named: readonly string[] = []): Story<P>[] {
  const groups = new Map<string, P[]>()
  for (const name of named) if (name.trim()) groups.set(name.trim(), [])
  for (const post of posts) {
    if (!post.campaign) continue
    groups.set(post.campaign, [...(groups.get(post.campaign) ?? []), post])
  }
  return [...groups.entries()].sort(([one], [other]) => one.localeCompare(other, undefined, { sensitivity: "base" })).map(([name, list]) => ({ name, posts: inOrder(list) }))
}

/** Posts that belong to no campaign. */
export function looseOf<P extends StoryPost>(posts: readonly P[]): P[] {
  return posts.filter((post) => !post.campaign)
}

export type StoryWrite = { id: string; campaign: string; storyOrder?: number }

/**
 * What to save so that the post sits at `index` in `campaign`. The campaign is
 * numbered 1, 2, 3 from the top, and only posts whose campaign or number
 * really changes are written, so dropping a post where it already is saves
 * nothing. The campaign it left keeps its numbers; a gap does no harm.
 */
export function arrange<P extends StoryPost>(posts: readonly P[], id: string, campaign: string, index: number): StoryWrite[] {
  const moving = posts.find((post) => post.id === id)
  if (!moving || !campaign) return []
  const rest = inOrder(posts.filter((post) => post.campaign === campaign && post.id !== id))
  const at = Math.max(0, Math.min(rest.length, Math.round(index)))
  const next = [...rest.slice(0, at), moving, ...rest.slice(at)]
  return next.flatMap((post, place) => (post.campaign === campaign && post.storyOrder === place + 1 ? [] : [{ id: post.id, campaign, storyOrder: place + 1 }]))
}

/** What to save to take a post out of its campaign. Nothing, if it is in none. */
export function takeOut<P extends StoryPost>(posts: readonly P[], id: string): StoryWrite[] {
  const post = posts.find((candidate) => candidate.id === id)
  return post && post.campaign ? [{ id, campaign: "", storyOrder: undefined }] : []
}

/** The posts as they will be once these writes have landed: what the page shows while Notion catches up. */
export function withWrites<P extends StoryPost>(posts: readonly P[], writes: Readonly<Record<string, StoryWrite>>): P[] {
  return posts.map((post) => {
    const write = writes[post.id]
    return write && (write.campaign !== post.campaign || write.storyOrder !== post.storyOrder) ? { ...post, campaign: write.campaign, storyOrder: write.storyOrder } : post
  })
}

/**
 * Which campaigns are on screen after one is pressed: at most `most`, side by
 * side. Pressing one that is showing puts it away; pressing another when the
 * screen is full replaces the one that has been up longest.
 */
export function toggleShown(shown: readonly string[], name: string, most = 2): string[] {
  if (shown.includes(name)) return shown.filter((other) => other !== name)
  return [...shown, name].slice(-most)
}

// ── Campaigns as blocks ──────────────────────────────────────────────────────

/** Two campaign names are the same if only their case or outer spaces differ. */
export const sameName = (one: string, other: string) => one.trim().toLowerCase() === other.trim().toLowerCase()

/** Where every post of a campaign sits now: what to write back to undo a rename or a removal. */
export function membersOf<P extends StoryPost>(posts: readonly P[], name: string): StoryWrite[] {
  return posts.filter((post) => post.campaign === name).map((post) => ({ id: post.id, campaign: post.campaign, storyOrder: post.storyOrder }))
}

/**
 * What to save to rename a campaign: the new name on every post in it, each
 * keeping its number. Nothing if the name is empty or unchanged, and `null` if
 * another campaign already has that name, which the page refuses.
 */
export function renameWrites<P extends StoryPost>(posts: readonly P[], from: string, to: string, others: readonly string[] = []): StoryWrite[] | null {
  const wanted = to.trim()
  if (!wanted || wanted === from) return []
  const taken = [...others, ...posts.map((post) => post.campaign)].some((name) => name && name !== from && sameName(name, wanted))
  if (taken) return null
  return posts.filter((post) => post.campaign === from).map((post) => ({ id: post.id, campaign: wanted, storyOrder: post.storyOrder }))
}

/** What to save to remove a campaign: every post in it goes back to none. No post is deleted. */
export function disbandWrites<P extends StoryPost>(posts: readonly P[], name: string): StoryWrite[] {
  return posts.filter((post) => post.campaign === name).map((post) => ({ id: post.id, campaign: "", storyOrder: undefined }))
}

/**
 * The campaigns in the order this person arranged them. A campaign the order
 * doesn't know yet goes after the ones it does, by name.
 */
export function inSavedOrder<S extends { name: string }>(stories: readonly S[], order: readonly string[]): S[] {
  const place = (name: string) => {
    const at = order.indexOf(name)
    return at < 0 ? Infinity : at
  }
  return [...stories].sort((one, other) => place(one.name) - place(other.name) || one.name.localeCompare(other.name, undefined, { sensitivity: "base" }))
}

/** The order after `name` is moved to sit at `index` among `names` (the campaigns as they are on screen). */
export function moveCampaign(names: readonly string[], name: string, index: number): string[] {
  if (!names.includes(name)) return [...names]
  const rest = names.filter((other) => other !== name)
  const at = Math.max(0, Math.min(rest.length, Math.round(index)))
  return [...rest.slice(0, at), name, ...rest.slice(at)]
}

/** A list of campaign names with one renamed. */
export function renamedIn(names: readonly string[], from: string, to: string): string[] {
  return names.map((name) => (name === from ? to : name))
}

/** A name for a new campaign that no campaign has yet. */
export function freshName(names: readonly string[], base = "New campaign"): string {
  if (!names.some((name) => sameName(name, base))) return base
  for (let count = 2; ; count += 1) {
    const next = `${base} ${count}`
    if (!names.some((name) => sameName(name, next))) return next
  }
}
