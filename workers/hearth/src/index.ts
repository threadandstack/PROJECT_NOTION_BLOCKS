import { Worker } from "@notionhq/workers"

// A worker of its own, apart from the ones that hold Daybreak, Lightsmith and
// Weave, so its reach is plain to see: one page, and the databases a person
// binds to it. It has no webhooks, no connection of its own and no secrets.
const worker = new Worker()
export default worker

// ─── The relationships page (Hearth) ─────────────────────────────
//
// A custom page over a pipeline of deals and the people behind them, in
// Daybreak's look. It reads four databases that already exist and adds none:
// deals, people, companies, and a ledger of what has been said (emails,
// messages, meetings) that another tool fills.
//
// A page cannot reach a mailbox, so Gmail is brought in two ways that need no
// sign-in here: the email history already logged in the ledger is shown on
// each person and deal, and a press opens Gmail itself, on a new draft to
// that person or on every thread with them.
//
// Property keys are the page's own; bind each to the column named here.
worker.customBlock("hearth", {
  name: "Hearth",
  description: "Your pipeline and the people in it: what needs you, where each deal stands, and what was last said.",
  icon: { type: "emoji", emoji: "🔥" },
  slashCommand: "hearth",
  path: "./blocks/hearth",
  command: "npx vite build",
  output: "dist",
  version: 1,
  grants: [
    // Deals and people: read them, change them where they are seen, and add new ones.
    { action: "page.read", resource: ["data_source:deals", "data_source:contacts"] },
    { action: "page.update", resource: ["data_source:deals", "data_source:contacts"] },
    { action: "page.insert", resource: ["data_source:deals", "data_source:contacts"] },
    // Deleting from the page is Notion's archive, which the page can undo.
    { action: "page.archive", resource: ["data_source:deals", "data_source:contacts"] },
    // Companies and the ledger are only read.
    { action: "page.read", resource: ["data_source:companies", "data_source:activity"] },
    // Sunrise and sunset, so the photograph changes when Daybreak's does. Must match SUN_URL in blocks/hearth/src/sun.ts.
    { action: "network.fetch", resource: "https://api.open-meteo.com" },
    // The photograph behind the page: the same pool as Daybreak, and the same choice of it.
    { action: "page.read", resource: "data_source:photos" },
    { action: "page.update", resource: "data_source:photos" },
    { action: "network.fetch", resource: "https://images.unsplash.com" },
    { action: "network.fetch", resource: "https://unsplash.com" },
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
        chosen: { name: "Chosen", description: "When this photograph was last picked with the \"another photograph\" button.", type: "date" },
      },
    },
    deals: {
      name: "Pipeline",
      description: "One row for each deal.",
      icon: { type: "emoji", emoji: "🎯" },
      properties: {
        title: { name: "Project name", description: "What the deal is called.", type: "title" },
        stage: { name: "Deal Stage", description: "Where the deal stands. Dragging a card on the board sets this.", type: "status" },
        value: { name: "Contract Value", description: "What the deal is worth.", type: "number" },
        chance: { name: "Close Probability", description: "How warm it is, as a percentage.", type: "number" },
        closeBy: { name: "Close by Date", description: "When it should be settled by.", type: "date" },
        contacted: { name: "Date Contacted", description: "When you were last in touch.", type: "date" },
        notes: { name: "Notes", description: "A line or two to yourself.", type: "rich_text" },
        contacts: { name: "Associated Contact", description: "The people on the deal.", type: "relation" },
        companies: { name: "Associated Company", description: "The company the deal is with.", type: "relation" },
      },
    },
    contacts: {
      name: "Contacts",
      description: "One row for each person.",
      icon: { type: "emoji", emoji: "👤" },
      properties: {
        title: { name: "Your Name", description: "The person's name.", type: "title" },
        email: { name: "Contact Email", description: "Where Gmail drafts are addressed.", type: "email" },
        phone: { name: "Phone Number", description: "Their number.", type: "phone_number" },
        job: { name: "Job Title", description: "What they do.", type: "rich_text" },
        lifecycle: { name: "Lifecycle", description: "Where the relationship stands.", type: "status" },
        kind: { name: "Contact Type", description: "Client, Lead, Partner and so on.", type: "multi_select" },
        linkedin: { name: "LinkedIn URL (Direct)", description: "Their LinkedIn profile.", type: "url" },
        bio: { name: "Bio", description: "A few words about them.", type: "rich_text" },
        company: { name: "Company", description: "Where they work.", type: "relation" },
        deals: { name: "Opportunity", description: "The deals they are part of.", type: "relation" },
      },
    },
    companies: {
      name: "Companies",
      description: "One row for each company. Only read, for its name.",
      icon: { type: "emoji", emoji: "🏢" },
      properties: {
        title: { name: "Contact", description: "The company's name.", type: "title" },
        website: { name: "Company Website", description: "Its site.", type: "url" },
      },
    },
    activity: {
      name: "Client activity",
      description: "A ledger of what has been said: one row for each email, message or meeting. Only read. Another tool fills it.",
      icon: { type: "emoji", emoji: "✉️" },
      properties: {
        title: { name: "Activity", description: "The subject, or a few words on what it was.", type: "title" },
        date: { name: "Activity Date", description: "When it happened.", type: "date" },
        channel: { name: "Channel", description: "Email, LinkedIn DM, WhatsApp, Meeting and so on.", type: "select" },
        kind: { name: "Activity Type", description: "Inbound, Outbound, Reply and so on.", type: "select" },
        summary: { name: "Content Summary", description: "A line on what was said.", type: "rich_text" },
        link: { name: "Source Reference", description: "A link to the thread, where there is one.", type: "rich_text" },
        contact: { name: "Contact", description: "Who it was with.", type: "relation" },
        deal: { name: "Project", description: "The deal it belongs to.", type: "relation" },
      },
    },
  },
})
