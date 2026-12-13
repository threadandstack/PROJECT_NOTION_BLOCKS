import { imageCover, Worker } from "@notionhq/workers"
import * as Builder from "@notionhq/workers/builder"
import * as Schema from "@notionhq/workers/schema"
import { MEDIA_PROPERTY, parseUpload } from "./media-upload.js"
import { BANDS, pickNew, searchesFor, searchUrl, SEEN_LIMIT, type UnsplashPhoto } from "./daybreak-photos.js"

// The worker runs on Node, but the project doesn't otherwise need Node's types.
declare const process: { env: Record<string, string | undefined> }

const worker = new Worker()
export default worker

// ─── Steplist ───────────────────────────────────────────────────────────────
//
// A numbered, connected steplist rendered inline in a Notion page. Each step is
// a row in a bound data source, so the content lives in Notion and stays
// editable from the database as well as from the block itself.
//
// Steps are ordered by `position` (a number) so the sequence is explicit rather
// than dependent on the view's own sort. `status` drives the bullet's
// appearance — the block reads the bound property's status groups (To do /
// In progress / Complete) rather than hard-coding option names, so it adapts to
// whatever status scheme the workspace already uses.
//
// The declaration key stays "timeline" on purpose. It is the stable identity
// every placed block instance is bound to, and renaming it would orphan the
// ones already on pages; only the display name and slash command are the
// block's public name.
worker.customBlock("timeline", {
  name: "Steplist",
  description:
    "A numbered list of steps under a heading. Each step expands to reveal its detail, and carries a status you can change in place.",
  icon: { type: "emoji", emoji: "🧭" },
  slashCommand: "steplist",
  path: "./blocks/steplist",
  command: "npx vite build",
  output: "dist",
  version: 1,
  // Read, add, edit and remove steps. Each viewer approves this once.
  grants: [{ action: "page", resource: "data_source:steps" }],
  dataSources: {
    steps: {
      name: "Steps",
      description: "One row per step on the timeline, in order.",
      icon: { type: "emoji", emoji: "🧭" },
      properties: {
        title: {
          name: "Title",
          description: "The step's label, shown next to its numbered bullet.",
          type: "title",
        },
        detail: {
          name: "Detail",
          description: "The body revealed when the step is expanded.",
          type: "rich_text",
        },
        status: {
          name: "Status",
          description:
            "Drives the bullet's appearance — complete, in progress, or not started.",
          type: "status",
        },
        position: {
          name: "Position",
          description:
            "Sort order. Lower numbers appear first; the bullet numbering follows this.",
          type: "number",
        },
        date: {
          name: "Date",
          description: "Optional date shown beneath the step's title.",
          type: "date",
        },
        // The steplist's heading lives in the same database as its steps: a row
        // whose Row type is "Title" is shown as the H3 and left out of the steps.
        kind: {
          name: "Row type",
          description:
            "Leave empty for a step. Set by the block to \"Title\" on the row that holds the steplist's heading (its Detail keeps the heading's formatting).",
          type: "select",
        },
      },
    },
  },
})

// ─── Tilting callout ────────────────────────────────────────────────────────
//
// A Notion callout (icon, text, colour) that leans towards the pointer on hover.
//
// Custom blocks have no per-instance storage, so each callout is a row in a
// shared Callouts database, found by the block's own ID in the `block`
// property. One database can hold every tilting callout in the workspace. The
// row is created on first save, so an untouched block never writes to Notion.
worker.customBlock("tiltingCallout", {
  name: "Tilting callout",
  description:
    "A callout that tilts to follow the cursor on hover. Icon, colour and formatted text work as in a Notion callout.",
  icon: { type: "emoji", emoji: "💡" },
  slashCommand: "tilting-callout",
  path: "./blocks/tilting-callout",
  command: "npx vite build",
  output: "dist",
  version: 1,
  // Read its row, create it on first save, and update it. Never archives.
  grants: [
    { action: "page.read", resource: "data_source:callouts" },
    { action: "page.insert", resource: "data_source:callouts" },
    { action: "page.update", resource: "data_source:callouts" },
  ],
  dataSources: {
    callouts: {
      name: "Callouts",
      description:
        "One row per tilting callout. Rows are created by the block; each is matched to its block by Block ID.",
      icon: { type: "emoji", emoji: "💡" },
      properties: {
        text: {
          name: "Text",
          description: "The callout's words, as plain text.",
          type: "title",
        },
        // Notion's custom block bridge drops title formatting in both
        // directions, so the formatted text travels here as JSON instead.
        formatted: {
          name: "Formatted text",
          description:
            "Set by the block: the callout's text with its formatting (bold, links, colour). Safe to hide; don't edit.",
          type: "rich_text",
        },
        icon: {
          name: "Icon",
          description: "A single emoji shown beside the text. Leave empty for no icon.",
          type: "rich_text",
        },
        colour: {
          name: "Colour",
          description:
            "A Notion colour, such as gray_background, blue_background or red. Plain hues colour the text; _background hues fill the callout.",
          type: "rich_text",
        },
        block: {
          name: "Block ID",
          description: "Set by the block to link the row to the callout it belongs to. Don't edit.",
          type: "rich_text",
        },
      },
    },
  },
})

// ─── Palette ────────────────────────────────────────────────────────────────
//
// A colour palette defined from hex codes. One Colours database is one palette:
// each colour is a row, and one row whose Row type is "Title" holds the
// palette's heading and layout. To show the same palette on another page,
// insert the block there and bind it to the same database.
//
// Colours pasted without a name are named from a bundled copy of the open
// Color Name List, so the block needs no network access.
worker.customBlock("palette", {
  name: "Palette",
  description:
    "A colour palette from hex codes. Paste codes to add colours, click a swatch to copy it, and check contrast at a glance.",
  icon: { type: "emoji", emoji: "🎨" },
  slashCommand: "palette",
  path: "./blocks/palette",
  command: "npx vite build",
  output: "dist",
  version: 1,
  // Read, add, edit and remove colours. Each viewer approves this once.
  grants: [{ action: "page", resource: "data_source:colours" }],
  dataSources: {
    colours: {
      name: "Colours",
      description: "One row per colour, in order, plus one Title row for the palette's heading.",
      icon: { type: "emoji", emoji: "🎨" },
      properties: {
        name: {
          name: "Name",
          description: "The colour's name. On the Title row, the palette's heading.",
          type: "title",
        },
        hex: {
          name: "Hex",
          description: "The colour as #RRGGBB. The block always saves it in this form.",
          type: "rich_text",
        },
        position: {
          name: "Position",
          description: "Order. Lower numbers come first; rows without one go last.",
          type: "number",
        },
        // Text rather than Select: the bridge silently drops a select value
        // that isn't already an option, so free-typed roles would vanish.
        role: {
          name: "Role",
          description: "Optional: Primary, Accent, Background and so on.",
          type: "rich_text",
        },
        notes: {
          name: "Notes",
          description:
            "Optional usage note, shown in the swatch's menu. On the Title row the block keeps its settings here; don't edit that one.",
          type: "rich_text",
        },
        kind: {
          name: "Row type",
          description: "Colour for a colour. Set by the block to \"Title\" on the row that holds the heading.",
          type: "select",
        },
      },
    },
  },
})

// ─── Bright up callout ──────────────────────────────────────────────────────
//
// A card in any colour: a pale tint at rest, filled with the colour on hover.
// Content edits like a Notion callout (headings, lists, to-dos, formatting).
// Each card is one row of the Bright up callouts database, matched by Block ID.
worker.customBlock("brightUpCallout", {
  name: "Bright up callout",
  description:
    "A callout in any colour that rests as a soft tint and fills with the colour on hover. Edits like a Notion callout.",
  icon: { type: "emoji", emoji: "✨" },
  slashCommand: "bright-up-callout",
  path: "./blocks/bright-up-callout",
  command: "npx vite build",
  output: "dist",
  version: 1,
  // Read its row, create it on first save, and update it. Never archives.
  grants: [
    { action: "page.read", resource: "data_source:brightCallouts" },
    { action: "page.insert", resource: "data_source:brightCallouts" },
    { action: "page.update", resource: "data_source:brightCallouts" },
  ],
  dataSources: {
    brightCallouts: {
      name: "Bright up callouts",
      description:
        "One row per Bright up callout. Rows are created by the block; each is matched to its block by Block ID.",
      icon: { type: "emoji", emoji: "✨" },
      properties: {
        text: {
          name: "Text",
          description: "The card's words, as plain text, one line per line.",
          type: "title",
        },
        // The bridge drops formatting, so the lines and their formatting travel as JSON.
        content: {
          name: "Content",
          description:
            "Set by the block: the card's lines (headings, lists, to-dos) with their formatting. Safe to hide; don't edit.",
          type: "rich_text",
        },
        icon: {
          name: "Icon",
          description: "A single emoji shown beside the content. Leave empty for no icon.",
          type: "rich_text",
        },
        colour: {
          name: "Colour",
          description: "The card's colour as a hex code, such as #337EA9.",
          type: "rich_text",
        },
        block: {
          name: "Block ID",
          description: "Set by the block to link the row to the card it belongs to. Don't edit.",
          type: "rich_text",
        },
      },
    },
  },
})

// ─── Gallery ────────────────────────────────────────────────────────────────
//
// A photo gallery from a database with a Files & media property: a masonry
// wall that fits its columns to the page width, or a slideshow. Clicking a
// photo opens it large; left and right flick through. Name, date and
// description sit quietly in each photo's bottom-right corner.
//
// Photos come from the Photos database and are only read. Each gallery's
// layout and choice of tags is a row of the Galleries database, matched by
// Block ID, as the Bright up callout does.
//
// New blocks go to Notion London first (Brendan, 5 Dec 2026), and to
// Thread & Stack once they've proved themselves.
worker.customBlock("gallery", {
  name: "Gallery",
  description:
    "A photo gallery from a database: a masonry wall or a slideshow. Click a photo to see it large and flick through with the arrow keys.",
  icon: { type: "emoji", emoji: "🖼️" },
  slashCommand: "gallery",
  path: "./blocks/gallery",
  command: "npx vite build",
  output: "dist",
  version: 1,
  // Read the photos; read, create and update this gallery's settings row. Never archives.
  grants: [
    { action: "page.read", resource: "data_source:photos" },
    { action: "page.read", resource: "data_source:galleries" },
    { action: "page.insert", resource: "data_source:galleries" },
    { action: "page.update", resource: "data_source:galleries" },
  ],
  dataSources: {
    photos: {
      name: "Photos",
      description: "One row per photo. The image goes in Photo; Name, Date and Description show on it.",
      icon: { type: "emoji", emoji: "🖼️" },
      properties: {
        name: {
          name: "Name",
          description: "The photo's title, shown in its corner.",
          type: "title",
        },
        photo: {
          name: "Photo",
          description: "The image, uploaded to Notion. A row with several images shows each of them.",
          type: "files",
        },
        tags: {
          name: "Tags",
          description: "Lets a gallery show only some photos: choose tags in the gallery's settings.",
          type: "multi_select",
        },
        date: {
          name: "Date",
          description: "When the photo was taken. Newest photos come first; shown in the corner.",
          type: "date",
        },
        description: {
          name: "Description",
          description: "A line or two about the photo, shown when it's opened large.",
          type: "rich_text",
        },
      },
    },
    galleries: {
      name: "Galleries",
      description: "One row per Gallery block, made by the block: its layout and which photos it shows.",
      icon: { type: "emoji", emoji: "🗂️" },
      properties: {
        name: {
          name: "Name",
          description: "A label for the row.",
          type: "title",
        },
        settings: {
          name: "Settings",
          description: "Set by the block: layout and chosen tags. Don't edit.",
          type: "rich_text",
        },
        block: {
          name: "Block ID",
          description: "Set by the block to link the row to its gallery. Don't edit.",
          type: "rich_text",
        },
      },
    },
  },
})

// ─── Daybreak ───────────────────────────────────────────────────────────────
//
// A custom page, not a block: a full-window photograph with the time, a
// greeting, the weather and the day's tasks, after the Momentum new-tab page.
// Made for Thread & Stack and for Brendan: the photograph follows the sun in
// South London, and the tasks are read the way his Tasks database is used
// (This week is the working list, Inbox is only ever a number).
//
// It reads the Tasks database and writes one thing to it: ticking a task sets
// Progress to Done. The database's own automation moves Schedule Status.
//
// Property keys are the page's own; bind each to the Tasks column named here.
worker.customBlock("daybreak", {
  name: "Daybreak",
  description:
    "A calm, full-page start to the day: a photograph that follows the sun, the time, the weather and today's tasks.",
  icon: { type: "emoji", emoji: "🌅" },
  slashCommand: "daybreak",
  path: "./blocks/daybreak",
  command: "npx vite build",
  output: "dist",
  version: 1,
  grants: [
    // Read the tasks, and mark one as done. Never creates or archives.
    { action: "page.read", resource: "data_source:tasks" },
    { action: "page.update", resource: "data_source:tasks" },
    // The menus along the top only read, and only when one is opened.
    { action: "page.read", resource: "data_source:projects" },
    { action: "page.read", resource: "data_source:documents" },
    { action: "page.read", resource: "data_source:meetings" },
    { action: "page.read", resource: "data_source:sessions" },
    { action: "page.read", resource: "data_source:links" },
    // The day's calendar, read from the Daybreak calendar database.
    { action: "page.read", resource: "data_source:events" },
    // The photographs: the pool is read from Notion, and each image comes straight from Unsplash.
    { action: "page.read", resource: "data_source:photos" },
    // Stepping to another photograph writes the time to its row, so every Daybreak page shows the same one.
    { action: "page.update", resource: "data_source:photos" },
    { action: "network.fetch", resource: "https://images.unsplash.com" },
    // The credit links to the photographer on Unsplash, as its terms ask.
    { action: "network.fetch", resource: "https://unsplash.com" },
    // The viewer's first name, for the greeting.
    { action: "user.read", resource: "current_user" },
    // The weather. Must match WEATHER_ORIGIN in blocks/daybreak/src/weather.ts.
    { action: "network.fetch", resource: "https://api.open-meteo.com" },
  ],
  dataSources: {
    tasks: {
      name: "Tasks",
      description: "Brendan's Tasks database. Only open tasks are read.",
      icon: { type: "emoji", emoji: "✅" },
      properties: {
        title: { name: "Task Name", description: "The task.", type: "title" },
        progress: {
          name: "Progress",
          description: "Not started, In progress, Done and so on. Ticking a task on the page sets this to Done.",
          type: "status",
        },
        schedule: {
          name: "Schedule Status",
          description: "Inbox, This week, Later. This week is the list the page shows.",
          type: "status",
        },
        start: {
          name: "Start date",
          description: "When the task is planned to start. A This week task whose start date has arrived belongs to today.",
          type: "date",
        },
        deadline: {
          name: "Hard deadline",
          description: "A date someone else is holding. A task due today or overdue is shown first.",
          type: "date",
        },
        area: { name: "Area", description: "Client, Sales, Marketing and so on. Shown in the Tasks menu.", type: "select" },
      },
    },
    // The rest feed the menus along the top. Keys must match blocks/daybreak/src/menus.ts.
    projects: {
      name: "Projects",
      description: "Open projects, soonest deadline first.",
      icon: { type: "emoji", emoji: "📁" },
      properties: {
        title: { name: "Project name", description: "The project.", type: "title" },
        progress: { name: "Progress", description: "Done and Cancelled projects are left out.", type: "status" },
        deadline: { name: "Hard deadline", description: "Orders the list and is shown beside the name.", type: "date" },
      },
    },
    documents: {
      name: "Documents",
      description: "The newest documents.",
      icon: { type: "emoji", emoji: "📄" },
      properties: {
        title: { name: "Name", description: "The document.", type: "title" },
        kind: { name: "Document Type", description: "Shown beside the name.", type: "select" },
        created: { name: "Created time", description: "Orders the list, newest first.", type: "created_time" },
      },
    },
    meetings: {
      name: "Meetings",
      description: "Meetings, latest date first.",
      icon: { type: "emoji", emoji: "🗓️" },
      properties: {
        title: { name: "Page", description: "The meeting.", type: "title" },
        date: { name: "Date", description: "Orders the list and is shown beside the name.", type: "date" },
      },
    },
    sessions: {
      name: "Setup Sessions",
      description: "Setup sessions, latest date first.",
      icon: { type: "emoji", emoji: "🧰" },
      properties: {
        title: { name: "Name", description: "The session.", type: "title" },
        date: { name: "Date", description: "Orders the list and is shown beside the name.", type: "date" },
      },
    },
    photos: {
      name: "Daybreak photos",
      description: "The pool of photographs, filled daily from Unsplash by the daybreakPhotosSync worker sync.",
      icon: { type: "emoji", emoji: "🏞️" },
      properties: {
        title: { name: "Name", description: "What the photograph shows.", type: "title" },
        image: { name: "Image", description: "The Unsplash image link the page loads.", type: "url" },
        author: { name: "Photographer", description: "Credited on the page.", type: "rich_text" },
        profile: { name: "Profile", description: "The photographer's Unsplash profile, linked from the credit.", type: "url" },
        band: { name: "Part of day", description: "Dawn, Morning, Afternoon, Evening or Night.", type: "select" },
        colour: { name: "Colour", description: "The photo's dominant colour. Tints the logo.", type: "rich_text" },
        hide: { name: "Hide", description: "Ticked photographs are never shown.", type: "checkbox" },
        chosen: { name: "Chosen", description: "When this photograph was last picked with the \"another photograph\" button. The one picked most recently today is shown on every Daybreak page.", type: "date" },
      },
    },
    events: {
      name: "Daybreak calendar",
      description: "The next few days of Brendan's calendar, filled from his Google calendar.",
      icon: { type: "emoji", emoji: "📅" },
      properties: {
        title: { name: "Name", description: "The event.", type: "title" },
        starts: { name: "Starts", description: "When it starts: an instant for a timed event, a day for an all-day one.", type: "rich_text" },
        ends: { name: "Ends", description: "When it ends, in the same form as Starts.", type: "rich_text" },
        allDay: { name: "All day", description: "Ticked for events without a time.", type: "checkbox" },
        location: { name: "Location", description: "Where it is, if the event says.", type: "rich_text" },
        link: { name: "Link", description: "The event in Google Calendar.", type: "url" },
        call: { name: "Call", description: "The video call link, if there is one.", type: "url" },
      },
    },
    links: {
      name: "Links",
      description: "Saved links, in name order. Clicking one opens its URL.",
      icon: { type: "emoji", emoji: "🔗" },
      properties: {
        title: { name: "Name", description: "What the link is.", type: "title" },
        url: { name: "URL", description: "Where it goes.", type: "url" },
        kind: { name: "Select", description: "The kind of link, shown beside the name.", type: "select" },
      },
    },
  },
})

// ─── Lightful ───────────────────────────────────────────────────────────
//
// A custom page of its own for writing social posts and sending them. It
// borrows Daybreak's look (the photograph and the glass) and nothing else:
// no code is shared and neither page knows about the other.
//
// The capability key is still "content", its first name, so a page already
// added keeps working.
//
// It publishes nothing itself. A post is sent by setting its Status to one of
// the publish options (see PUBLISH_ACTIONS in blocks/lightful/src/posts.ts),
// which a separate publishing worker watches for. Results are only read.
//
// Property keys are the page's own; bind each to the column named here.
worker.customBlock("content", {
  name: "Lightful",
  description: "Write social posts, see how each network will show them, send them, and see how they did.",
  icon: { type: "emoji", emoji: "✍️" },
  slashCommand: "lightful",
  path: "./blocks/lightful",
  command: "npx vite build",
  output: "dist",
  version: 1,
  grants: [
    // Read the posts, write them, and make new ones. Never archives.
    { action: "page.read", resource: "data_source:posts" },
    { action: "page.update", resource: "data_source:posts" },
    { action: "page.insert", resource: "data_source:posts" },
    // How posts did: read only.
    { action: "page.read", resource: "data_source:results" },
    // How each post grew, day by day: read only.
    { action: "page.read", resource: "data_source:snapshots" },
    // Videos being planned: read, move on a step, and add an idea. Never archives.
    { action: "page.read", resource: "data_source:videos" },
    { action: "page.update", resource: "data_source:videos" },
    { action: "page.insert", resource: "data_source:videos" },
    // Opening a link needs its origin granted. These are where published posts
    // live, taken from the Post URL column; add an origin when a new network is
    // connected.
    { action: "network.fetch", resource: "https://www.linkedin.com" },
    { action: "network.fetch", resource: "https://bsky.app" },
    { action: "network.fetch", resource: "https://x.com" },
    // Sunrise and sunset, so the photograph changes when Daybreak's does. Must match SUN_URL in blocks/lightful/src/sun.ts.
    { action: "network.fetch", resource: "https://api.open-meteo.com" },
    // The photograph behind the page: the same pool as Daybreak, and the same choice of it.
    { action: "page.read", resource: "data_source:photos" },
    { action: "page.update", resource: "data_source:photos" },
    { action: "network.fetch", resource: "https://images.unsplash.com" },
    { action: "network.fetch", resource: "https://unsplash.com" },
    // Where pictures are sent (see "Pictures for posts" below). Its origin is set
    // in the environment as MEDIA_WEBHOOK_ORIGIN, so it stays out of this file.
    ...(process.env.MEDIA_WEBHOOK_ORIGIN ? [{ action: "network.fetch" as const, resource: process.env.MEDIA_WEBHOOK_ORIGIN }] : []),
  ],
  dataSources: {
    photos: {
      name: "Daybreak photos",
      description: "The pool of photographs Daybreak uses. Bind the same database, so both pages show the same photograph.",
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
    posts: {
      name: "Social Publishing",
      description: "The posts. The page writes drafts here and sets Status to ask for a post to be sent.",
      icon: { type: "emoji", emoji: "📣" },
      properties: {
        title: { name: "Content", description: "The post's name, which only you see.", type: "title" },
        status: {
          name: "Status",
          description: "Where the post is. Setting it to a publish option is what sends the post.",
          type: "select",
        },
        channels: { name: "Channels", description: "The accounts to post to.", type: "multi_select" },
        copy: { name: "Post's Copy", description: "The post's words.", type: "rich_text" },
        firstComment: { name: "First Comment", description: "Posted under the post, where a network allows it.", type: "rich_text" },
        publishAt: { name: "Publish At", description: "When to send it, for a scheduled post.", type: "date" },
        media: { name: "Post's Media", description: "Pictures and video. Read only: they are added in Notion.", type: "files" },
        sentAt: { name: "Sent At", description: "When it went out. Written by the publishing worker.", type: "date" },
        postUrl: { name: "Post URL", description: "The published post. Written by the publishing worker.", type: "url" },
        note: { name: "Note from Buffer Worker", description: "What the publishing worker said, shown when a post fails.", type: "rich_text" },
        bufferIds: {
          name: "Buffer Post IDs",
          description: "Set once a post has been handed over. Only read, to know a post can no longer be edited here.",
          type: "rich_text",
        },
        campaign: { name: "Campaign", description: "The campaign a post belongs to in Story Builder. Posts that share a name are one story.", type: "select" },
        storyOrder: { name: "Story order", description: "The post's place in its campaign, counted from 1. Set by dragging in Story Builder.", type: "number" },
      },
    },
    results: {
      name: "Social Analytics",
      description: "How published posts did. Read only.",
      icon: { type: "emoji", emoji: "📈" },
      properties: {
        title: { name: "Post", description: "The post.", type: "title" },
        service: { name: "Service", description: "The network.", type: "select" },
        channel: { name: "Channel", description: "The account it went out on. Splits the analytics by channel.", type: "select" },
        status: { name: "Status", description: "Only posts marked sent are counted.", type: "select" },
        publishedAt: { name: "Published At", description: "Orders the list, newest first.", type: "date" },
        impressions: { name: "Impressions", description: "How many times it was seen.", type: "number" },
        engagement: { name: "Engagement Rate %", description: "Averaged across the period.", type: "number" },
        reactions: { name: "Reactions", description: "Reactions.", type: "number" },
        comments: { name: "Comments", description: "Comments.", type: "number" },
        url: { name: "Post URL", description: "Opens the published post.", type: "url" },
        bufferId: { name: "Buffer Post ID", description: "Ties a result to the post it belongs to.", type: "rich_text" },
        postText: { name: "Post Text", description: "Shown for a post that was not written on this page.", type: "rich_text" },
        clicks: { name: "Clicks", description: "Clicks.", type: "number" },
        reposts: { name: "Reposts", description: "Reposts.", type: "number" },
        shares: { name: "Shares", description: "Shares.", type: "number" },
      },
    },
    snapshots: {
      name: "Performance Snapshots",
      description: "Dated copies of each post's figures. Read only: they draw a published post's growth since it went out.",
      icon: { type: "emoji", emoji: "📉" },
      properties: {
        title: { name: "Snapshot", description: "The snapshot's name.", type: "title" },
        bufferId: { name: "Buffer Post ID", description: "Ties a snapshot to its post.", type: "rich_text" },
        capturedAt: { name: "Captured At", description: "The day the figures were taken.", type: "date" },
        impressions: { name: "Impressions", description: "How many times it had been seen by then.", type: "number" },
        reactions: { name: "Reactions", description: "Used where a network reports no impressions.", type: "number" },
        comments: { name: "Comments", description: "Comments by then.", type: "number" },
      },
    },
    videos: {
      name: "Videos",
      description: "Videos being planned. The page adds ideas and moves a video on a step; scripts are written in each video's own page.",
      icon: { type: "emoji", emoji: "🎬" },
      properties: {
        title: { name: "Project name", description: "The video's name.", type: "title" },
        status: { name: "Status", description: "Where the video is, from idea to done.", type: "status" },
        epic: { name: "Epic", description: "The series it belongs to.", type: "select" },
        description: { name: "Project description", description: "A line on what it is about.", type: "rich_text" },
        shootDate: { name: "Shoot Date", description: "The day it is filmed.", type: "date" },
        date: { name: "Date", description: "The day it is due out.", type: "date" },
        wave: { name: "Shoot Wave", description: "Which batch of filming it belongs to.", type: "select" },
      },
    },
  },
})

// ─── Daybreak photos ────────────────────────────────────────────────────────
//
// Once a day, adds new nature photographs from Unsplash to the "Daybreak
// photos" database, a handful for each part of the day. The Daybreak page
// draws from that database, so the photographs never run out and Brendan
// can't predict them. He removes one he dislikes by ticking Hide on its row.
//
// The database already exists in Notion (type "attached"); bind it with
// `ntn workers databases attach daybreakPhotos <database>`. The Unsplash key
// is the worker's UNSPLASH_ACCESS_KEY environment variable and never reaches
// the page. See src/daybreak-photos.ts for what Unsplash's terms require.
const daybreakPhotos = worker.database("daybreakPhotos", {
  type: "attached",
  initialTitle: "Daybreak photos",
  primaryKeyProperty: "Photo ID",
  schema: {
    properties: {
      Name: Schema.title(),
      "Photo ID": Schema.richText(),
      Image: Schema.url(),
      Photographer: Schema.richText(),
      Profile: Schema.url(),
      "Part of day": Schema.select(BANDS.map((name) => ({ name }))),
      Colour: Schema.richText(),
      Added: Schema.date(),
      // "Hide" is deliberately not declared here. Columns the worker declares are
      // read-only in Notion; Hide is Brendan's own column, so he can tick it.
    },
  },
})

// Unsplash's free tier allows 50 requests an hour. A run makes at most 35, once a day,
// so the pacer only spaces them out; it is not what keeps the run under the limit.
const unsplashPacer = worker.pacer("unsplash", { allowedRequests: 1, intervalMs: 1500 })

type DaybreakPhotoState = { seen: string[]; runs?: number }

/** Unsplash says how many requests are left this hour. Stop while there is still one in hand. */
const spent = (response: Response) => response.status === 403 || response.status === 429 || Number(response.headers.get("x-ratelimit-remaining") ?? "50") < 1

worker.sync("daybreakPhotosSync", {
  database: daybreakPhotos,
  // Only ever adds rows. A row is never sent twice, so a ticked Hide is never undone.
  mode: "incremental",
  schedule: "1d",
  execute: async (state: DaybreakPhotoState | undefined) => {
    const key = process.env.UNSPLASH_ACCESS_KEY
    if (!key) throw new Error("UNSPLASH_ACCESS_KEY is not set for this worker.")
    const headers = { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" }
    const seen = new Set(state?.seen ?? [])
    const today = new Date().toISOString().slice(0, 10)
    const runs = state?.runs ?? 0
    const changes = []
    // If Unsplash's hourly limit runs out part-way, the run keeps what it has and stops.
    let limited = false

    for (const search of searchesFor(runs)) {
      if (limited) break
      await unsplashPacer.wait()
      const response = await fetch(searchUrl(search), { headers })
      if (!response.ok) {
        if (spent(response)) break
        throw new Error(`Unsplash search failed with ${response.status}.`)
      }
      limited = spent(response)
      const body = (await response.json()) as { results?: UnsplashPhoto[] }

      for (const row of pickNew(body.results ?? [], search.band, seen)) {
        if (limited) break
        // Unsplash asks to be told when a photo is put to use. No report, no row.
        await unsplashPacer.wait()
        const reported = await fetch(`https://api.unsplash.com/photos/${encodeURIComponent(row.id)}/download`, { headers })
        limited = spent(reported)
        if (!reported.ok) continue
        seen.add(row.id)
        changes.push({
          type: "upsert" as const,
          key: row.id,
          cover: imageCover(row.preview),
          properties: {
            Name: Builder.title(row.name),
            "Photo ID": Builder.richText(row.id),
            Image: Builder.url(row.image),
            Photographer: Builder.richText(row.photographer),
            Profile: Builder.url(row.profile),
            "Part of day": Builder.select(row.band),
            Colour: Builder.richText(row.colour),
            Added: Builder.date(today),
          },
        })
      }
    }

    return { changes, hasMore: false, nextState: { seen: [...seen].slice(-SEEN_LIMIT), runs: runs + 1 } }
  },
})

// ─── Daybreak calendar ──────────────────────────────────────────────────────
//
// A block can't reach a calendar, so the Daybreak page reads the next few days
// of Brendan's calendar from this small Notion database. Only names, times,
// places and links are kept; src/daybreak-calendar.ts decides what is kept.
//
// The sync that fills it from Google Calendar is not connected yet. Notion's
// own Google sign-in for workers (worker.oauth with provider "google") is not
// enabled for this account: a deploy that declares it is refused. Until a
// connection is chosen the database stays empty and the page shows no calendar.
worker.database("daybreakEvents", {
  type: "managed",
  initialTitle: "Daybreak calendar",
  primaryKeyProperty: "Event ID",
  schema: {
    properties: {
      Name: Schema.title(),
      "Event ID": Schema.richText(),
      // For reading in Notion. The page reads Starts and Ends, which carry no time zone to misread.
      When: Schema.date(),
      Starts: Schema.richText(),
      Ends: Schema.richText(),
      "All day": Schema.checkbox(),
      Location: Schema.richText(),
      Link: Schema.url(),
      Call: Schema.url(),
    },
  },
})

// ─── Pictures for posts ─────────────────────────────────────────────────────
//
// A custom page can't upload a file. The Lightful page sends a picture
// here instead, as JSON, and this puts it into Notion and adds it to the
// post's media. It only ever adds: nothing already on the post is removed.
//
// The webhook's address is the only thing that lets a request in, so it is
// kept out of this repository. A request must also name a page that has the
// media column, which only someone who can see the posts can do.
declare const Buffer: { from(data: string, encoding: "base64"): Uint8Array }
declare const Blob: new (parts: Uint8Array[], options: { type: string }) => unknown

const decodeBase64 = (data: string) => new Uint8Array(Buffer.from(data, "base64"))

worker.webhook("postMedia", {
  title: "Post media",
  description: "Takes a picture sent by the Lightful page and adds it to a post's media.",
  // Answers at once, so the page learns whether the picture was taken. No Notion calls here.
  verify: (request) => {
    if (request.method !== "POST") return { status: 200, body: "ok", deliver: false }
    const parsed = parseUpload(request.rawBody, () => new Uint8Array())
    if (!parsed.ok) return { status: 400, contentType: "application/json", body: JSON.stringify({ ok: false, reason: parsed.reason }) }
    return { status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, received: request.rawBody.length }) }
  },
  execute: async (events, { notion }) => {
    for (const event of events) {
      const parsed = parseUpload(event.rawBody, decodeBase64)
      if (!parsed.ok) {
        console.log(`postMedia: refused. ${parsed.reason}`)
        continue
      }
      const { pageId, name, type, bytes } = parsed.upload

      // The page must have the media column, and what is there already is kept.
      const page = (await notion.pages.retrieve({ page_id: pageId })) as { properties?: Record<string, { type?: string; files?: unknown[] }> }
      const media = page.properties?.[MEDIA_PROPERTY]
      if (media?.type !== "files") {
        console.log(`postMedia: refused. The page has no "${MEDIA_PROPERTY}" files column.`)
        continue
      }
      type Kept = { type: "file"; name: string; file: { url: string } } | { type: "external"; name: string; external: { url: string } }
      const kept = (media.files ?? []).flatMap((file): Kept[] => {
        const item = file as { name?: string; type?: string; file?: { url: string }; external?: { url: string } }
        if (item.type === "file" && item.file) return [{ type: "file", name: item.name ?? "file", file: { url: item.file.url } }]
        if (item.type === "external" && item.external) return [{ type: "external", name: item.name ?? "file", external: { url: item.external.url } }]
        return []
      })

      const made = await notion.fileUploads.create({ mode: "single_part", filename: name, content_type: type })
      await notion.fileUploads.send({ file_upload_id: made.id, file: { filename: name, data: new Blob([bytes], { type }) as never } })
      await notion.pages.update({
        page_id: pageId,
        properties: { [MEDIA_PROPERTY]: { files: [...kept, { type: "file_upload" as const, name, file_upload: { id: made.id } }] } } as never,
      })
      console.log(`postMedia: added ${name} (${bytes.length} bytes) to a post that had ${kept.length}.`)
    }
  },
})

// ─── Weave ──────────────────────────────────────────────────────────────────
//
// A custom page of its own for long-form writing: blog posts, build notes and
// event write-ups, each a row in its own database. It borrows Daybreak's look
// (the photograph and the glass) and nothing else: no code is shared with
// Daybreak or Lightful.
//
// The writing itself is Markdown kept in a text column on each row, declared
// below as `draft`, because a custom page cannot read or write a page's body.
// Two webhooks further down carry it between that column and the body.
//
// Property keys are the page's own; bind each to the column named here.
import { allowedIds, DRAFT_PROPERTY, fits, fromRichText, isAllowed, parseRequest, toRichText } from "./weave-body.js"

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
    // Read the pieces, write them, and make new ones. Never archives.
    { action: "page.read", resource: "data_source:blogs" },
    { action: "page.update", resource: "data_source:blogs" },
    { action: "page.insert", resource: "data_source:blogs" },
    { action: "page.read", resource: "data_source:builds" },
    { action: "page.update", resource: "data_source:builds" },
    { action: "page.insert", resource: "data_source:builds" },
    { action: "page.read", resource: "data_source:events" },
    { action: "page.update", resource: "data_source:events" },
    { action: "page.insert", resource: "data_source:events" },
    // Sunrise and sunset, so the photograph changes when Daybreak's does. Must match SUN_URL in blocks/weave/src/sun.ts.
    { action: "network.fetch", resource: "https://api.open-meteo.com" },
    // The photograph behind the page: the same pool as Daybreak, and the same choice of it.
    { action: "page.read", resource: "data_source:photos" },
    { action: "page.update", resource: "data_source:photos" },
    { action: "network.fetch", resource: "https://images.unsplash.com" },
    { action: "network.fetch", resource: "https://unsplash.com" },
    // Where the page asks for writing to be carried to or from a page's body (see
    // "Weave's body copy" below). The origin is set in the environment, so it stays
    // out of this file; a worker's webhooks share one origin, so the pictures' one serves.
    ...((process.env.WEAVE_WEBHOOK_ORIGIN ?? process.env.MEDIA_WEBHOOK_ORIGIN)
      ? [{ action: "network.fetch" as const, resource: (process.env.WEAVE_WEBHOOK_ORIGIN ?? process.env.MEDIA_WEBHOOK_ORIGIN) as string }]
      : []),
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
