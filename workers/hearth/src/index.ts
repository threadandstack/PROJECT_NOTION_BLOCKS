import { Worker } from "@notionhq/workers"

// A worker of its own, apart from the ones that hold Daybreak, Lightsmith and
// Weave, so its reach is plain to see: one page, and the databases a person
// binds to it. It has no webhooks, no connection of its own and no secrets.
const worker = new Worker()
export default worker

// ─── The relationships page (Hearth) ─────────────────────────────
//
// A custom page over a pipeline of deals and the people behind them, in
// Daybreak's look. It reads databases that already exist and adds none:
// deals, people, companies, a ledger of what has been said (emails, messages)
// that another tool fills, and the work around a deal: its meetings, its
// tasks, its documents and its proposals. A task can be ticked and added
// from a deal; the rest of that work is only read, and opens in Notion.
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
    // The work around a deal. Meetings, documents and proposals are only read.
    { action: "page.read", resource: ["data_source:meetings", "data_source:tasks", "data_source:documents", "data_source:proposals"] },
    // A task is ticked where it is seen, and one can be added to a deal.
    { action: "page.update", resource: "data_source:tasks" },
    { action: "page.insert", resource: "data_source:tasks" },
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
        meetings: { name: "Meeting", description: "The meetings held about the deal.", type: "relation" },
        proposals: { name: "Proposal", description: "The proposals written for the deal.", type: "relation" },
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
    meetings: {
      name: "Meetings",
      description: "One row for each meeting. Only read. Shown on the deal and the people it names.",
      icon: { type: "emoji", emoji: "🗓️" },
      properties: {
        title: { name: "Page", description: "What the meeting is called.", type: "title" },
        date: { name: "Date", description: "When it is, or was.", type: "date" },
        status: { name: "Status", description: "Whether it has been held.", type: "status" },
        contact: { name: "Related Contact", description: "Who it is with.", type: "relation" },
        deal: { name: "Deal", description: "The deal it is about.", type: "relation" },
        tasks: { name: "Tasks", description: "The tasks that came out of it.", type: "relation" },
      },
    },
    tasks: {
      name: "Tasks",
      description: "One row for each task. Tasks that name a deal show on it, where they can be ticked and added.",
      icon: { type: "emoji", emoji: "☑️" },
      properties: {
        title: { name: "Task Name", description: "What is to be done.", type: "title" },
        progress: { name: "Progress", description: "Not started, In progress, Done and so on. Ticking a task on the page sets this to Done.", type: "status" },
        due: { name: "Deadline date", description: "When it is due.", type: "date" },
        deal: { name: "Deal", description: "The deal it belongs to. A task added on the page is tied to the deal that is open.", type: "relation" },
        meetings: { name: "Meetings", description: "The meetings it came out of.", type: "relation" },
        documents: { name: "Documents", description: "The documents it produced.", type: "relation" },
      },
    },
    documents: {
      name: "Documents",
      description: "One row for each document. Only read. Shown on the person it was written for and on their deals.",
      icon: { type: "emoji", emoji: "📄" },
      properties: {
        title: { name: "Name", description: "What the document is called.", type: "title" },
        kind: { name: "Document Type", description: "Strategy, Proposal, Explainer and so on.", type: "select" },
        status: { name: "Status", description: "Whether it is finished.", type: "status" },
        url: { name: "URL", description: "A link to it elsewhere, where there is one.", type: "url" },
        created: { name: "Created time", description: "When it was made. The newest sit first.", type: "created_time" },
        client: { name: "Client", description: "Who it was written for.", type: "relation" },
        tasks: { name: "Tasks", description: "The tasks it belongs to.", type: "relation" },
      },
    },
    proposals: {
      name: "Proposals",
      description: "One row for each proposal. Only read. Shown with the documents on its deal.",
      icon: { type: "emoji", emoji: "✍️" },
      properties: {
        title: { name: "SoW", description: "What the proposal is called.", type: "title" },
        status: { name: "Approval Status", description: "Where it stands with the client.", type: "status" },
        date: { name: "Project Date", description: "The date on it.", type: "date" },
        deal: { name: "Project", description: "The deal it is for.", type: "relation" },
        customer: { name: "Customer", description: "Who it is for.", type: "relation" },
      },
    },
  },
})
