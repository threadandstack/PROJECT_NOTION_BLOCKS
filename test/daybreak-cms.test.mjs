import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"
import { bandAt, PHOTOS, photoFor } from "../blocks/daybreak-cms/src/photos.ts"
import {
  blockers,
  compact,
  confirmLine,
  countFor,
  DRAFT_STATUSES,
  fromLocalInput,
  handleOf,
  isEditable,
  NETWORKS,
  networkOf,
  NEW_STATUS,
  planDesk,
  postName,
  preview,
  PUBLISH_ACTIONS,
  summarise,
  toLocalInput,
  toPosts,
  toResults,
  whenText,
} from "../blocks/daybreak-cms/src/posts.ts"

const blockDir = new URL("../blocks/daybreak-cms/src/", import.meta.url)
const row = (id, values) => ({ id, propertiesByKey: { status: "Drafting", channels: [], ...values } })
const NOW = "2026-12-11T12:00:00.000Z"
const [QUEUE, SCHEDULE, , PUBLISH_NOW] = PUBLISH_ACTIONS

// ── Posts and the desk ───────────────────────────────────────────────────────

test("a post reads its plain values, and one with no name is called by its first words", () => {
  const [post] = toPosts([row("a", { title: "  ", copy: "First line of the post\nSecond line", channels: ["Personal X (ada)"], media: ["https://x/1.png", "https://x/2.png"] })])
  assert.equal(post.title, "")
  assert.equal(postName(post), "First line of the post")
  assert.deepEqual(post.channels, ["Personal X (ada)"])
  assert.equal(post.mediaCount, 2)
  assert.equal(post.media, "https://x/1.png")
  assert.equal(postName({ title: "", copy: "" }), "Untitled post")
  assert.ok(postName({ title: "", copy: "x".repeat(200) }).length <= 64)
})

test("the desk sorts posts into drafts, going out, needing a look and published", () => {
  const desk = planDesk(
    toPosts([
      row("idea", { status: "Idea" }),
      row("odd", { status: "Something new" }),
      row("later", { status: "Scheduled", publishAt: "2026-12-20T09:00:00.000Z" }),
      row("sooner", { status: "Publish at Time", publishAt: "2026-12-12T09:00:00.000Z" }),
      row("queued", { status: "Publish to Queue" }),
      row("bad", { status: "Failed" }),
      row("old", { status: "Published", sentAt: "2026-11-01T09:00:00.000Z" }),
      row("new", { status: "Published", sentAt: "2026-12-01T09:00:00.000Z" }),
    ])
  )
  const ids = (posts) => posts.map((post) => post.id)
  // An unfamiliar status is a draft, so no post can fall off the page.
  assert.deepEqual(ids(desk.drafts), ["idea", "odd"])
  // Soonest first; a queued post with no time yet goes last.
  assert.deepEqual(ids(desk.queued), ["sooner", "later", "queued"])
  assert.deepEqual(ids(desk.failed), ["bad"])
  assert.deepEqual(ids(desk.published), ["new", "old"])
})

test("a post can be rewritten until it has been handed to the worker", () => {
  for (const status of DRAFT_STATUSES) assert.equal(isEditable({ status, handedOver: false }), true)
  assert.equal(isEditable({ status: "", handedOver: false }), true)
  assert.equal(isEditable({ status: "Scheduled", handedOver: true }), false)
  assert.equal(isEditable({ status: "Publish Now", handedOver: false }), false)
  assert.equal(isEditable({ status: "Published", handedOver: true }), false)
  // A failure before the hand-over can be fixed and sent again; one after it can't be re-sent from here.
  assert.equal(isEditable({ status: "Failed", handedOver: false }), true)
  assert.equal(isEditable({ status: "Failed", handedOver: true }), false)
  assert.ok(DRAFT_STATUSES.includes(NEW_STATUS))
})

// ── Networks ─────────────────────────────────────────────────────────────────

test("a channel's network and account are read from its name", () => {
  assert.equal(networkOf("Personal Linkedin (ada)"), "linkedin")
  assert.equal(networkOf("Personal X (someone_on_X)"), "x")
  assert.equal(networkOf("Company Bluesky (@engines)"), "bluesky")
  assert.equal(networkOf("Company GoogleMyBusiness (engines)"), "google")
  assert.equal(networkOf("Threads (ada)"), "threads")
  assert.equal(networkOf("Instagram"), "instagram")
  // "x" inside another word is not X.
  assert.equal(networkOf("Company Fax (engines)"), "other")
  assert.equal(handleOf("Company Bluesky (@engines)"), "engines")
  assert.equal(handleOf("Newsletter"), "Newsletter")
})

test("X counts a link as 23 characters, however long it is", () => {
  const link = "https://example.com/a/very/long/address/that/goes/on/and/on/for/a/while"
  assert.equal(countFor("x", `Read this ${link}`), "Read this ".length + 23)
  assert.equal(countFor("linkedin", `Read this ${link}`), `Read this ${link}`.length)
})

test("a preview cuts the words where the feed does and counts what is left", () => {
  const long = "word ".repeat(120).trim()
  const linkedin = preview("linkedin", long, false)
  assert.equal(linkedin.folded, true)
  assert.ok(linkedin.shown.length <= NETWORKS.linkedin.fold)
  assert.ok(!linkedin.shown.endsWith(" "))
  assert.equal(linkedin.left, NETWORKS.linkedin.limit - long.length)
  assert.deepEqual(linkedin.warnings, [])

  const short = preview("linkedin", "One line.", false)
  assert.equal(short.folded, false)
  assert.equal(short.shown, "One line.")

  // Many short lines fold by line count, not length.
  const lines = preview("linkedin", "a\nb\nc\nd\ne", false)
  assert.equal(lines.shown, "a\nb\nc")
  assert.equal(lines.folded, true)
})

test("a preview warns about what a network won't take", () => {
  const tooLong = preview("x", "x".repeat(300), false)
  assert.equal(tooLong.left, -20)
  assert.match(tooLong.warnings[0], /20 over X's limit of 280/)

  assert.match(preview("instagram", "A caption", false).warnings[0], /needs a picture/)
  assert.deepEqual(preview("instagram", "A caption", true).warnings, [])
  assert.match(preview("x", "Hello", false, "A link underneath").warnings[0], /no first comment/)
  assert.deepEqual(preview("linkedin", "Hello", false, "A link underneath").warnings, [])
})

// ── Publishing ───────────────────────────────────────────────────────────────

test("nothing can be sent without words and a channel", () => {
  assert.deepEqual(blockers(QUEUE, { copy: " ", channels: [], hasMedia: false }, NOW), ["Write the post first.", "Choose at least one channel."])
  assert.deepEqual(blockers(QUEUE, { copy: "Hello", channels: ["Personal Linkedin (ada)"], hasMedia: false }, NOW), [])
})

test("scheduling needs a time that hasn't passed; the other ways need none", () => {
  const draft = { copy: "Hello", channels: ["Personal Linkedin (ada)"], hasMedia: false }
  assert.deepEqual(blockers(SCHEDULE, draft, NOW), ["Set a time."])
  assert.deepEqual(blockers(SCHEDULE, { ...draft, publishAt: "2026-12-11T11:00:00.000Z" }, NOW), ["Set a time that hasn't passed."])
  assert.deepEqual(blockers(SCHEDULE, { ...draft, publishAt: "2026-12-12T09:00:00.000Z" }, NOW), [])
  assert.deepEqual(blockers(PUBLISH_NOW, draft, NOW), [])
})

test("a post too long for one of its channels can't be sent, and says which", () => {
  const draft = { copy: "x".repeat(290), channels: ["Personal Linkedin (ada)", "Personal X (ada)"], hasMedia: false }
  assert.deepEqual(blockers(QUEUE, draft, NOW), ["Too long for X by 10."])
})

test("the publish options are the Status names the worker watches for, and each is confirmed in words", () => {
  assert.deepEqual(
    PUBLISH_ACTIONS.map((action) => action.status),
    ["Publish to Queue", "Publish at Time", "Next Buffer Slot", "Publish Now"]
  )
  assert.equal(PUBLISH_ACTIONS.filter((action) => action.needsTime).length, 1)
  assert.equal(confirmLine(PUBLISH_NOW, 1), "Publish straight away, on 1 channel?")
  assert.equal(confirmLine(QUEUE, 3), "Add to the queue at the first free slot, on 3 channels?")
})

// ── Times ────────────────────────────────────────────────────────────────────

test("a time survives the trip to a date field and back", () => {
  const instant = "2026-12-14T09:30:00.000Z"
  assert.equal(fromLocalInput(toLocalInput(instant)), instant)
  assert.equal(toLocalInput(undefined), "")
  assert.equal(toLocalInput("not a date"), "")
  assert.equal(fromLocalInput(""), undefined)
  // A bare day has no time, so nine in the morning is offered.
  assert.equal(toLocalInput("2026-12-14"), "2026-12-14T09:00")
})

test("a time is said the way a person would", () => {
  const now = new Date(2026, 11, 11, 12, 0)
  assert.equal(whenText(new Date(2026, 11, 11, 16, 5).toISOString(), now), "today, 16:05")
  assert.equal(whenText(new Date(2026, 11, 12, 9, 30).toISOString(), now), "tomorrow, 09:30")
  assert.equal(whenText(new Date(2026, 11, 14, 9, 30).toISOString(), now), "Mon 14 Dec, 09:30")
  assert.equal(whenText("2026-12-14", now), "Mon 14 Dec")
  assert.equal(whenText(undefined, now), "")
})

// ── Results ──────────────────────────────────────────────────────────────────

test("the summary covers only the period, and averages each post's engagement", () => {
  const results = toResults([
    row("a", { title: "A", publishedAt: "2026-12-05T10:00:00.000Z", impressions: 1000, engagement: 4 }),
    row("b", { title: "B", publishedAt: "2026-12-01T10:00:00.000Z", impressions: 3000, engagement: 6 }),
    row("old", { title: "Old", publishedAt: "2026-10-01T10:00:00.000Z", impressions: 9000, engagement: 50 }),
    row("unsent", { title: "No date", impressions: 5 }),
  ])
  const summary = summarise(results, new Date(NOW), 30)
  assert.equal(summary.posts, 2)
  assert.equal(summary.impressions, 4000)
  assert.equal(summary.engagement, 5)
  assert.equal(summary.best.title, "B")
  assert.deepEqual(summarise([], new Date(NOW)), { posts: 0, impressions: 0, engagement: 0, best: undefined })
})

test("large numbers are shortened", () => {
  assert.equal(compact(950), "950")
  assert.equal(compact(1840), "1.8k")
  assert.equal(compact(3000), "3k")
  assert.equal(compact(2_400_000), "2.4m")
})

// ── The page's own files ─────────────────────────────────────────────────────

test("every photograph is bundled, and each part of the day has one", async () => {
  const files = await readdir(new URL("photos/", blockDir))
  for (const [band, photos] of Object.entries(PHOTOS)) {
    assert.ok(photos.length > 0, band)
    for (const photo of photos) assert.ok(files.includes(`${photo.id}.webp`), `${photo.id}.webp`)
  }
  assert.equal(bandAt(3), "night")
  assert.equal(bandAt(9), "morning")
  assert.equal(bandAt(22), "night")
  assert.notEqual(photoFor("morning", 1).id, photoFor("morning", 2).id)
})

test("the page stands on its own: it imports nothing from another block", async () => {
  for (const file of await readdir(blockDir)) {
    if (!/\.(ts|tsx)$/.test(file)) continue
    const source = await readFile(new URL(file, blockDir), "utf8")
    for (const [, from] of source.matchAll(/from\s+"([^"]+)"/g)) {
      assert.ok(!from.startsWith("../"), `${file} imports ${from}`)
    }
  }
})

test("the page never sends a post itself: it only ever writes to Notion", async () => {
  for (const file of await readdir(blockDir)) {
    if (!/\.(ts|tsx)$/.test(file)) continue
    const source = await readFile(new URL(file, blockDir), "utf8")
    assert.ok(!/\bfetch\(|XMLHttpRequest|buffer\.com/i.test(source), `${file} reaches the network`)
  }
})

test("every key the page reads or writes is declared for it", async () => {
  const declared = await readFile(new URL("../src/index.ts", import.meta.url), "utf8")
  const section = declared.slice(declared.indexOf('worker.customBlock("content"'), declared.indexOf("// ─── Daybreak photos"))
  for (const key of ["title", "status", "channels", "copy", "firstComment", "publishAt", "media", "sentAt", "postUrl", "note", "bufferIds"]) {
    assert.match(section, new RegExp(`\\b${key}: \\{`), key)
  }
  for (const key of ["service", "publishedAt", "impressions", "engagement", "reactions", "comments", "url"]) {
    assert.match(section, new RegExp(`\\b${key}: \\{`), key)
  }
  for (const source of ["posts", "results"]) assert.match(section, new RegExp(`data_source:${source}"`), source)
  // It may make and change posts, never archive them.
  assert.ok(!section.includes("page.archive"))
})
