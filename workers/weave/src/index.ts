import { Worker } from "@notionhq/workers"
import { allowedIds, DRAFT_PROPERTY, fits, fromRichText, isAllowed, parseRequest, toRichText } from "./weave-body.js"

// The worker runs on Node, but the project doesn't otherwise need Node's types.
declare const process: { env: Record<string, string | undefined> }

// A worker of its own, apart from the one that holds Daybreak, Lightsmith and
// the small blocks, so its reach is plain to see: one page, two webhooks, and
// a connection shared with the three databases it writes in and nothing else.
const worker = new Worker()
export default worker

// ─── Weave ──────────────────────────────────────────────────────────────────
//
// A custom page of its own for long-form writing: blog posts, build notes and
// event write-ups, each a row in its own database. It borrows Daybreak's look
// (the photograph and the glass) and nothing else: no code is shared with
// Daybreak or Lightsmith.
//
// The writing itself is Markdown kept in a text column on each row, declared
// below as `draft`, because a custom page cannot read or write a page's body.
// Two webhooks further down carry it between that column and the body.
//
// Property keys are the page's own; bind each to the column named here.
const weaveDraft = {
  name: DRAFT_PROPERTY,
  description: "The writing, as Markdown. The page keeps it here because it cannot reach a page's body.",
  type: "rich_text",
} as const

// What Blogs and Builds have in common: they are the same database twice over.
const weaveArticle = {
  title: { name: "Name", description: "The piece's title.", type: "title" },
  standfirst: { name: "Description", description: "A sentence or two under the title.", type: "rich_text" },
  status: { name: "Status", description: "Where the piece is on its way to the site.", type: "status" },
  stage: { name: "Content Stage", description: "Idea, Draft, Ready to Publish, Published or Archived.", type: "select" },
  date: { name: "Publication Date", description: "When it goes out, or went out.", type: "date" },
  theme: { name: "Theme", description: "What kind of piece it is.", type: "select" },
  intro: { name: "Intro (max 50 chars)", description: "The short line on the card.", type: "rich_text" },
  readingTime: { name: "Reading time", description: "The page can work this out from the writing.", type: "rich_text" },
  featured: { name: "Featured", description: "Ticked pieces are given more room on the site.", type: "checkbox" },
  draft: weaveDraft,
} as const

worker.customBlock("weave", {
  name: "Weave",
  description: "A calm place to write blog posts, build notes and event write-ups, and keep their details in order.",
  icon: { type: "emoji", emoji: "🪶" },
  slashCommand: "weave",
  path: "./blocks/weave",
  command: "npx vite build",
  output: "dist",
  version: 1,
  grants: [
    // Read the pieces, write them, and make new ones.
    { action: "page.read", resource: "data_source:blogs" },
    { action: "page.update", resource: "data_source:blogs" },
    { action: "page.insert", resource: "data_source:blogs" },
    { action: "page.read", resource: "data_source:builds" },
    { action: "page.update", resource: "data_source:builds" },
    { action: "page.insert", resource: "data_source:builds" },
    { action: "page.read", resource: "data_source:events" },
    { action: "page.update", resource: "data_source:events" },
    { action: "page.insert", resource: "data_source:events" },
    // Deleting an idea or a piece still being written, from the library: Notion's archive, which the page can undo.
    { action: "page.archive", resource: ["data_source:blogs", "data_source:builds", "data_source:events"] },
    // Sunrise and sunset, so the photograph changes when Daybreak's does. Must match SUN_URL in blocks/weave/src/sun.ts.
    { action: "network.fetch", resource: "https://api.open-meteo.com" },
    // The photograph behind the page: the same pool as Daybreak, and the same choice of it.
    { action: "page.read", resource: "data_source:photos" },
    { action: "page.update", resource: "data_source:photos" },
    { action: "network.fetch", resource: "https://images.unsplash.com" },
    { action: "network.fetch", resource: "https://unsplash.com" },
    // Where the page asks for writing to be carried to or from a page's body (see
    // "Weave's body copy" below). The origin is set in the environment, so it stays
    // out of this file.
    ...(process.env.WEAVE_WEBHOOK_ORIGIN ? [{ action: "network.fetch" as const, resource: process.env.WEAVE_WEBHOOK_ORIGIN }] : []),
  ],
  dataSources: {
    photos: {
      name: "Daybreak photos",
      description: "The pool of photographs Daybreak uses. Bind the same database, so every Daybreak page shows the same photograph.",
      icon: { type: "emoji", emoji: "🏞️" },
      properties: {
        title: { name: "Name", description: "What the photograph shows.", type: "title" },
        image: { name: "Image", description: "The Unsplash image link the page loads.", type: "url" },
        author: { name: "Photographer", description: "Credited on the page.", type: "rich_text" },
        profile: { name: "Profile", description: "The photographer's Unsplash profile, linked from the credit.", type: "url" },
        band: { name: "Part of day", description: "Dawn, Morning, Afternoon, Evening or Night.", type: "select" },
        colour: { name: "Colour", description: "The photo's dominant colour, shown while it loads.", type: "rich_text" },
        hide: { name: "Hide", description: "Ticked photographs are never shown.", type: "checkbox" },
        chosen: { name: "Chosen", description: "When this photograph was last picked with the \"another photograph\" button. The one picked most recently today is shown on every Daybreak page.", type: "date" },
      },
    },
    blogs: {
      name: "Blogs",
      description: "Blog posts.",
      icon: { type: "emoji", emoji: "📰" },
      properties: { ...weaveArticle },
    },
    builds: {
      name: "Builds",
      description: "Notes on things built and shipped.",
      icon: { type: "emoji", emoji: "🛠️" },
      properties: {
        ...weaveArticle,
        build: { name: "Build", description: "Which build the note belongs to.", type: "select" },
        version: { name: "Version", description: "For example v1.2.", type: "rich_text" },
        releaseType: { name: "Release Type", description: "Major, Minor or Patch.", type: "select" },
        changeType: { name: "Change Type", description: "Added, Changed, Improved, Fixed, Shipped or Removed.", type: "multi_select" },
        changelog: { name: "Changelog", description: "What changed, in a line or two.", type: "rich_text" },
      },
    },
    events: {
      name: "Events",
      description: "Event write-ups.",
      icon: { type: "emoji", emoji: "🎟️" },
      properties: {
        title: { name: "Name", description: "The event's name.", type: "title" },
        standfirst: { name: "Summary", description: "A sentence or two for the card.", type: "rich_text" },
        status: { name: "Status", description: "Where the write-up is on its way to the site.", type: "status" },
        date: { name: "Date", description: "When the event is, or was.", type: "date" },
        format: { name: "Format", description: "Talk, Workshop, Meetup and so on.", type: "select" },
        role: { name: "Role", description: "Hosted, Attended, Spoke or Panel.", type: "select" },
        topics: { name: "Topics", description: "What it was about.", type: "multi_select" },
        location: { name: "Location", description: "City and country, or Online.", type: "rich_text" },
        venue: { name: "Venue", description: "Where it was held.", type: "rich_text" },
        organiser: { name: "Organiser", description: "Who ran it.", type: "rich_text" },
        slug: { name: "Slug", description: "The address on the site: lowercase, with hyphens.", type: "rich_text" },
        eventUrl: { name: "Event URL", description: "The event's own page.", type: "url" },
        recordingUrl: { name: "Recording URL", description: "Where to watch it.", type: "url" },
        slidesUrl: { name: "Slides URL", description: "Where the slides are.", type: "url" },
        featured: { name: "Featured", description: "Ticked events are given more room on the site.", type: "checkbox" },
        draft: weaveDraft,
      },
    },
  },
})

// ─── Weave's body copy ──────────────────────────────────────────────────────
//
// The Weave page keeps a piece's writing as Markdown in its "Weave draft"
// column. These two webhooks carry it to and from the page's body:
//
//  - weaveSet replaces the body with the draft, so the piece reads properly
//    in Notion and anything that publishes from the body has it;
//  - weavePull copies the body into the draft, for a piece written in Notion.
//
// Neither can tell the page how it went (a webhook's reply is closed to a
// custom page), so the page watches the row instead.
//
// Safeguards. A webhook's address is the only thing that lets a request in,
// so it is kept out of this repository. A page is only touched when it sits
// in one of the databases listed in WEAVE_DATABASE_IDS (comma-separated
// database or data source ids, set in the worker's environment); with none
// listed, everything is refused. Both need NOTION_API_TOKEN, and that
// connection shared with those databases.
//
// NOT YET RUN AGAINST NOTION: the Markdown calls (pages.retrieveMarkdown and
// pages.updateMarkdown exist in the installed @notionhq/client 5.26; whether
// the worker's client has them at run time, and how "replace_content" treats
// a body with child pages, is unverified), and reading a long text column a
// page at a time through pages.properties.retrieve.
type WeaveNotion = {
  pages: {
    retrieve(args: { page_id: string }): Promise<unknown>
    update(args: { page_id: string; properties: Record<string, unknown> }): Promise<unknown>
    retrieveMarkdown(args: { page_id: string }): Promise<{ markdown: string; truncated: boolean }>
    updateMarkdown(args: { page_id: string; type: "replace_content"; replace_content: { new_str: string; allow_deleting_content?: boolean } }): Promise<unknown>
    properties: { retrieve(args: { page_id: string; property_id: string; start_cursor?: string }): Promise<unknown> }
  }
}

/** The page, if Weave may touch it, with the id of its draft column. */
async function weavePiece(notion: WeaveNotion, pageId: string, what: string): Promise<{ draftId: string } | undefined> {
  const page = (await notion.pages.retrieve({ page_id: pageId })) as { parent?: unknown; properties?: Record<string, { id?: string; type?: string }> }
  if (!isAllowed(page.parent, allowedIds(process.env.WEAVE_DATABASE_IDS))) {
    console.log(`${what}: refused. The page is not in one of Weave's databases (WEAVE_DATABASE_IDS).`)
    return undefined
  }
  const draft = page.properties?.[DRAFT_PROPERTY]
  if (draft?.type !== "rich_text" || !draft.id) {
    console.log(`${what}: refused. The page has no "${DRAFT_PROPERTY}" text column.`)
    return undefined
  }
  return { draftId: draft.id }
}

/** The whole of the draft column. A page's own properties stop at 25 pieces of text, so it is read a page at a time. */
async function weaveDraftText(notion: WeaveNotion, pageId: string, draftId: string): Promise<string> {
  const items: unknown[] = []
  let cursor: string | undefined
  do {
    const part = (await notion.pages.properties.retrieve({ page_id: pageId, property_id: draftId, ...(cursor ? { start_cursor: cursor } : {}) })) as {
      results?: { rich_text?: unknown }[]
      rich_text?: unknown[]
      has_more?: boolean
      next_cursor?: string | null
    }
    if (part.results) items.push(...part.results.map((result) => result.rich_text))
    else if (part.rich_text) items.push(...part.rich_text)
    cursor = part.has_more && part.next_cursor ? part.next_cursor : undefined
  } while (cursor)
  return fromRichText(items)
}

const weaveVerify = (request: { method: string; rawBody: string }) => {
  if (request.method !== "POST") return { status: 200, body: "ok", deliver: false }
  const asked = parseRequest(request.rawBody)
  if (!asked.ok) return { status: 400, contentType: "application/json" as const, body: JSON.stringify({ ok: false, reason: asked.reason }) }
  return { status: 200, contentType: "application/json" as const, body: JSON.stringify({ ok: true }) }
}

worker.webhook("weaveSet", {
  title: "Weave: set in the page",
  description: "Replaces a piece's page body with the writing in its Weave draft column.",
  verify: weaveVerify,
  execute: async (events, context) => {
    const notion = context.notion as unknown as WeaveNotion
    for (const event of events) {
      const asked = parseRequest(event.rawBody)
      if (!asked.ok) {
        console.log(`weaveSet: refused. ${asked.reason}`)
        continue
      }
      const piece = await weavePiece(notion, asked.pageId, "weaveSet")
      if (!piece) continue
      const text = await weaveDraftText(notion, asked.pageId, piece.draftId)
      // An empty draft must never wipe a body: that is what "Bring in from the page" is for.
      if (!text.trim()) {
        console.log("weaveSet: refused. The draft is empty, so the body was left as it is.")
        continue
      }
      // Child pages and databases in the body are never deleted: Notion refuses the change instead.
      await notion.pages.updateMarkdown({ page_id: asked.pageId, type: "replace_content", replace_content: { new_str: text, allow_deleting_content: false } })
      console.log(`weaveSet: set ${text.length} characters in a page's body.`)
    }
  },
})

worker.webhook("weavePull", {
  title: "Weave: bring in from the page",
  description: "Copies a piece's page body, as Markdown, into its Weave draft column.",
  verify: weaveVerify,
  execute: async (events, context) => {
    const notion = context.notion as unknown as WeaveNotion
    for (const event of events) {
      const asked = parseRequest(event.rawBody)
      if (!asked.ok) {
        console.log(`weavePull: refused. ${asked.reason}`)
        continue
      }
      const piece = await weavePiece(notion, asked.pageId, "weavePull")
      if (!piece) continue
      const body = await notion.pages.retrieveMarkdown({ page_id: asked.pageId })
      // Half a body in the draft could later be set back over the whole of it.
      if (body.truncated || !fits(body.markdown)) {
        console.log("weavePull: refused. The body is too long to bring in whole, so the draft was left as it is.")
        continue
      }
      await notion.pages.update({ page_id: asked.pageId, properties: { [DRAFT_PROPERTY]: { rich_text: toRichText(body.markdown) } } })
      console.log(`weavePull: brought ${body.markdown.length} characters into a draft.`)
    }
  },
})
