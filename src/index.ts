import { Worker } from "@notionhq/workers"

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
