import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"
import { against, bufferIdsOf, byChannel, byMonth, median, monthKey, postFor, resultsFor, usualFor, niceScale, topPosts, totals, withCommas } from "../blocks/lightsmith/src/analytics.ts"
import { bandAt, PHOTOS, photoFor } from "../blocks/lightsmith/src/photos.ts"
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
  planBoard,
  planDesk,
  postName,
  preview,
  PUBLISH_ACTIONS,
  summarise,
  toLocalInput,
  toPosts,
  toResults,
  whenText,
} from "../blocks/lightsmith/src/posts.ts"

const blockDir = new URL("../blocks/lightsmith/src/", import.meta.url)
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
  assert.equal(bandAt(3 * 60), "night")
  assert.equal(bandAt(9 * 60), "morning")
  assert.equal(bandAt(22 * 60), "night")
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

test("the page never sends a post itself: its one request sends a picture to its own worker", async () => {
  for (const file of await readdir(blockDir)) {
    if (!/\.(ts|tsx)$/.test(file)) continue
    const source = await readFile(new URL(file, blockDir), "utf8")
    if (file === "media.ts") {
      assert.deepEqual(source.match(/\bfetch\([^,)]*/g), ["fetch(webhook"], "media.ts sends anywhere but the picture webhook")
      assert.ok(!/XMLHttpRequest|buffer\.com|https?:\/\//i.test(source), "media.ts names an address")
      continue
    }
    if (file === "sun.ts") {
      // The one other request: today's sunrise and sunset, which carries nothing about the reader or a post.
      assert.deepEqual(source.match(/\bfetch\([^,)]*/g), ["fetch(SUN_URL"], "sun.ts asks for anything but the sun")
      assert.match(source, /https:\/\/api\.open-meteo\.com\/v1\/forecast/)
      continue
    }
    assert.ok(!/\bfetch\(|XMLHttpRequest|buffer\.com/i.test(source), `${file} reaches the network`)
  }
})

test("every key the page reads or writes is declared for it", async () => {
  const declared = await readFile(new URL("../src/index.ts", import.meta.url), "utf8")
  const section = declared.slice(declared.indexOf('worker.customBlock("content"'), declared.indexOf("// ─── Daybreak photos"))
  for (const key of ["title", "status", "channels", "copy", "firstComment", "publishAt", "media", "sentAt", "postUrl", "note", "bufferIds"]) {
    assert.match(section, new RegExp(`\\b${key}: \\{`), key)
  }
  for (const key of ["service", "channel", "bufferId", "postText", "clicks", "reposts", "shares", "publishedAt", "impressions", "engagement", "reactions", "comments", "url"]) {
    assert.match(section, new RegExp(`\\b${key}: \\{`), key)
  }
  for (const source of ["posts", "results"]) assert.match(section, new RegExp(`data_source:${source}"`), source)
  // It may archive a post or a video (delete, which the page can undo), and nothing else.
  const archives = section.match(/"page\.archive", resource: (\[[^\]]*\]|"[^"]*")/g) ?? []
  assert.deepEqual(archives, ['"page.archive", resource: ["data_source:posts", "data_source:videos"]'])
})

// ── The analytics view ───────────────────────────────────────────────────────

const result = (id, values) => row(id, { status: "sent", channel: "Personal", title: id, ...values })

test("a year of months ends with the one now is in, keeps empty months, and breaks engagement where there is none", () => {
  const results = toResults([
    result("a", { publishedAt: "2026-12-05T10:00:00.000Z", impressions: 100, engagement: 4 }),
    result("b", { publishedAt: "2026-12-01", impressions: 300, engagement: 6, channel: "Company" }),
    result("c", { publishedAt: "2026-10-20", impressions: 50 }),
    result("old", { publishedAt: "2025-11-30", impressions: 9000, engagement: 9 }),
    result("draft", { publishedAt: "2026-12-02", impressions: 7000, engagement: 9, status: "draft" }),
  ])
  const months = byMonth(results, new Date(NOW))
  assert.equal(months.length, 12)
  assert.equal(months[0].key, "2026-01")
  assert.equal(months[0].label, "Jan 26")
  const december = months.at(-1)
  assert.deepEqual([december.key, december.current, december.posts, december.impressions, december.engagement], ["2026-12", true, 2, 400, 5])
  assert.deepEqual(december.channels.map((channel) => channel.name), ["Company", "Personal"])
  const october = months.find((month) => month.key === "2026-10")
  assert.deepEqual([october.posts, october.impressions, october.engagement], [1, 50, undefined])
  assert.deepEqual([months[10].posts, months[10].impressions, months[10].engagement], [0, 0, undefined])
  assert.equal(monthKey("2026-07-31"), "2026-07")
})

test("totals count only sent posts, and average engagement over the posts that have a rate", () => {
  const results = toResults([
    result("a", { impressions: 100, reactions: 3, engagement: 2 }),
    result("b", { impressions: 300, reactions: 5, engagement: 4 }),
    result("none", { reactions: 1 }),
    result("draft", { impressions: 999, reactions: 99, engagement: 50, status: "draft" }),
  ])
  assert.deepEqual(totals(results), { posts: 3, impressions: 400, reactions: 9, engagement: 3 })
  assert.equal(totals([]).engagement, undefined)
})

test("channels are ordered by posts, and the long tail folds into Other", () => {
  const rows = []
  for (const [name, count] of [["A", 5], ["B", 4], ["C", 3], ["D", 2], ["E", 1], ["", 1]]) for (let i = 0; i < count; i++) rows.push(result(name + i, { channel: name }))
  assert.deepEqual(byChannel(toResults(rows), 4).map((share) => [share.name, share.posts]), [["A", 5], ["B", 4], ["C", 3], ["Other", 4]])
  assert.equal(byChannel(toResults(rows)).at(-1).name, "No channel")
})

test("top posts are the most seen of the last year", () => {
  const results = toResults([
    result("small", { publishedAt: "2026-11-01", impressions: 10 }),
    result("big", { publishedAt: "2026-03-01", impressions: 900 }),
    result("unseen", { publishedAt: "2026-11-02" }),
    result("ancient", { publishedAt: "2024-01-01", impressions: 99999 }),
  ])
  assert.deepEqual(topPosts(results, new Date(NOW)).map((post) => post.id), ["big", "small"])
})

test("an axis runs from zero to a round number at or above the data", () => {
  assert.deepEqual(niceScale(28554), { max: 30000, ticks: [0, 10000, 20000, 30000] })
  assert.deepEqual(niceScale(7.6), { max: 8, ticks: [0, 2, 4, 6, 8] })
  assert.deepEqual(niceScale(16).ticks, [0, 5, 10, 15, 20])
  assert.deepEqual(niceScale(0), { max: 1, ticks: [0, 1] })
  assert.equal(withCommas(177203), "177,203")
})

// ── A published post's own results ───────────────────────────────────────────

test("a post finds its results by Buffer's id, one for each channel, and by its address failing that", () => {
  const results = toResults([
    result("li", { bufferId: "6a6a55eb0bf049181fa235c2", url: "https://x/1" }),
    result("x", { bufferId: "6a6a55eb0bf049181fa235c3" }),
    result("other", { bufferId: "ffff", url: "https://x/9" }),
    result("blank", {}),
  ])
  assert.deepEqual(bufferIdsOf("Personal X (ada)=6a6a55eb0bf049181fa235c2\nCompany=6a6a55eb0bf049181fa235c3"), ["6a6a55eb0bf049181fa235c2", "6a6a55eb0bf049181fa235c3"])
  assert.deepEqual(bufferIdsOf("b-99"), ["b-99"])
  assert.deepEqual(resultsFor({ bufferIds: "A=6a6a55eb0bf049181fa235c2\nB=6a6a55eb0bf049181fa235c3" }, results).map((r) => r.id), ["li", "x"])
  assert.deepEqual(resultsFor({ bufferIds: "A=unknown", postUrl: "https://x/9" }, results).map((r) => r.id), ["other"])
  assert.deepEqual(resultsFor({ bufferIds: "" }, results), [])
})

test("the usual is the median of the other posts on the same channel in the last year", () => {
  const results = toResults([
    result("me", { publishedAt: "2026-12-01", impressions: 4000, engagement: 6 }),
    result("a", { publishedAt: "2026-11-01", impressions: 1000, engagement: 2 }),
    result("b", { publishedAt: "2026-10-01", impressions: 2000, engagement: 3 }),
    result("c", { publishedAt: "2026-09-01", impressions: 90000, engagement: 4 }),
    result("unrated", { publishedAt: "2026-08-01" }),
    result("elsewhere", { publishedAt: "2026-11-01", impressions: 5, engagement: 50, channel: "Company" }),
    result("ancient", { publishedAt: "2024-01-01", impressions: 5, engagement: 50 }),
  ])
  assert.deepEqual(usualFor(results[0], results, new Date(NOW)), { posts: 4, impressions: 2000, engagement: 3 })
  assert.equal(median([4, 1, 3, 2]), 2.5)
  assert.equal(median([]), undefined)
})

test("a post against the usual is said in words", () => {
  assert.equal(against(4000, 2000), "2× your usual")
  assert.equal(against(5200, 2000), "2.6× your usual")
  assert.equal(against(2600, 2000), "30% above your usual")
  assert.equal(against(1500, 2000), "25% below your usual")
  assert.equal(against(2040, 2000), "About your usual")
  assert.equal(against(10, 0), "Above your usual")
})

test("a result finds the post it was written as, by Buffer's id or by its address", () => {
  const posts = [{ id: "p1", bufferIds: "A=abc" }, { id: "p2", bufferIds: "", postUrl: "https://x/2" }]
  const [byId, byUrl, neither] = toResults([result("a", { bufferId: "abc" }), result("b", { url: "https://x/2" }), result("c", {})])
  assert.equal(postFor(byId, posts).id, "p1")
  assert.equal(postFor(byUrl, posts).id, "p2")
  assert.equal(postFor(neither, posts), undefined)
})

test("the board keeps ideas, drafts and posts on hold apart, and lists every published post newest first", () => {
  const board = planBoard(toPosts([
    row("idea", { status: "Idea", title: "An idea" }),
    row("draft", { status: "Drafting" }),
    row("odd", { status: "Something new" }),
    row("held", { status: "On Hold" }),
    row("later", { status: "Scheduled", publishAt: "2026-12-20T09:00:00.000Z" }),
    row("sooner", { status: "Publish to Queue", publishAt: "2026-12-12T09:00:00.000Z" }),
    row("failed", { status: "Failed" }),
    row("old", { status: "Published", sentAt: "2026-11-01T09:00:00.000Z" }),
    row("new", { status: "Published", sentAt: "2026-12-01T09:00:00.000Z" }),
  ]))
  const ids = (list) => list.map((post) => post.id)
  assert.deepEqual(ids(board.ideas), ["idea"])
  assert.deepEqual(ids(board.drafts), ["draft", "odd"])
  assert.deepEqual(ids(board.held), ["held"])
  assert.deepEqual(ids(board.queued), ["sooner", "later"])
  assert.deepEqual(ids(board.failed), ["failed"])
  assert.deepEqual(ids(board.published), ["new", "old"])
})

test("a picture is drawn to fit and never enlarged, and small ones go as they are", async () => {
  const { fitWithin, goesAsIs, SEND_LIMIT, toBase64 } = await import("../blocks/lightsmith/src/media.ts")
  assert.deepEqual(fitWithin(4000, 3000, 2048), { width: 2048, height: 1536 })
  assert.deepEqual(fitWithin(600, 1200, 800), { width: 400, height: 800 })
  assert.deepEqual(fitWithin(640, 480, 2048), { width: 640, height: 480 })
  assert.equal(goesAsIs("image/png", SEND_LIMIT), true)
  assert.equal(goesAsIs("image/png", SEND_LIMIT + 1), false)
  assert.equal(goesAsIs("image/heic", 10), false)
  assert.equal(toBase64(new TextEncoder().encode("hello")), "aGVsbG8=")
})

test("a figure counting up keeps its shape and ends on the real value", async () => {
  const { rollText } = await import("../blocks/lightsmith/src/roll.ts")
  assert.equal(rollText("89,469", 0.5), "44,735")
  assert.equal(rollText("89,469", 0), "0")
  assert.equal(rollText("3.8%", 0.5), "1.9%")
  assert.equal(rollText("3.8%", 1), "3.8%")
  assert.equal(rollText("48", 0.25), "12")
  assert.equal(rollText("–", 0.5), "–")
})

// ── One photograph on every Daybreak page ───────────────────────────────────

test("every Daybreak page keeps the same rule for choosing a photograph", () => {
  const one = readFileSync(new URL("../blocks/daybreak/src/pool.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n")
  const other = readFileSync(new URL("../blocks/lightsmith/src/pool.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n")
  assert.equal(one, other)
})

test("the photograph chosen last today wins; otherwise the day picks", async () => {
  const { settle } = await import("../blocks/lightsmith/src/pool.ts")
  const now = new Date(2026, 11, 11, 15, 0)
  const at = (hour, day = 11) => new Date(2026, 11, day, hour, 0).toISOString()
  const pool = (...chosen) => chosen.map((value, place) => ({ photo: { id: place + 1 }, chosen: value }))
  assert.equal(settle(pool(undefined, undefined, undefined), now, 4), 1)
  assert.equal(settle(pool(at(9), at(14), undefined), now, 0), 1)
  // Yesterday's choice is forgotten.
  assert.equal(settle(pool(at(20, 10), undefined, undefined), now, 2), 2)
  // This page's own press shows at once, until a later choice arrives from elsewhere.
  assert.equal(settle(pool(at(9), undefined, undefined), now, 0, { id: 3, at: Date.parse(at(14)) }), 2)
  assert.equal(settle(pool(at(14, 11), undefined, undefined), now, 0, { id: 3, at: Date.parse(at(10)) }), 0)
})

test("both pages turn a pool row into the same photograph", async () => {
  const cms = await import("../blocks/lightsmith/src/photos.ts")
  const daybreak = await import("../blocks/daybreak/src/photos.ts")
  const values = { image: "https://images.unsplash.com/photo-1", author: "Ada", title: "A hill", colour: "#446688", profile: "https://unsplash.com/@ada" }
  const one = cms.poolPhoto("row-1", values)
  const other = daybreak.poolPhoto("row-1", values)
  assert.equal(one.id, other.id)
  assert.equal((await one.load()).default, (await other.load()).default)
  assert.equal(cms.poolPhoto("row-1", { ...values, hide: true }), undefined)
})

test("both pages change photograph at the same minute", async () => {
  const cms = await import("../blocks/lightsmith/src/photos.ts")
  const daybreak = await import("../blocks/daybreak/src/day.ts")
  const sun = cms.readSun({ daily: { sunrise: ["2026-12-11T07:58"], sunset: ["2026-12-11T15:51"] } })
  assert.deepEqual(sun, { sunrise: 478, sunset: 951 })
  assert.equal(cms.readSun({}), undefined)
  assert.deepEqual(cms.DEFAULT_SUN, daybreak.DEFAULT_SUN)
  for (let minutes = 0; minutes < 24 * 60; minutes += 5) {
    assert.equal(cms.bandAt(minutes, sun), daybreak.bandAt(minutes, sun), String(minutes))
    assert.equal(cms.bandAt(minutes), daybreak.bandAt(minutes), String(minutes))
  }
})

test("a press on the scratchpad walks idea, drafting, on hold, and never sends", async () => {
  const { nextStep, SCRATCH_STEPS, ringOf, circleFor, DRAFT_STATUSES } = await import("../blocks/lightsmith/src/posts.ts")
  assert.deepEqual(SCRATCH_STEPS.map((step) => step.status).sort(), [...DRAFT_STATUSES].sort())
  assert.equal(nextStep("Idea").status, "Drafting")
  assert.equal(nextStep("Drafting").status, "On Hold")
  assert.equal(nextStep("On Hold").status, "Idea")
  assert.equal(nextStep("Published").status, "Idea")
  assert.equal(ringOf("circle-dashed"), "dashed")
  assert.equal(ringOf("circle-three-eighths"), 0.375)
  assert.equal(ringOf("circle-remove"), "remove")
  assert.deepEqual(nextStep("Drafting").icon, { name: "circle-remove", color: "yellow" })
  assert.equal(ringOf("star"), undefined)
  // A row's own circle icon wins; any other icon gives way to the status's.
  assert.deepEqual(circleFor({ status: "Idea", icon: { name: "circle-half", color: "green" } }), { name: "circle-half", color: "green" })
  assert.equal(circleFor({ status: "Drafting", icon: { name: "star" } }).name, "circle-three-eighths")
})

test("photo choices keep the order they were pressed in, though Notion keeps a date only to the minute", async () => {
  const { settle, stamp } = await import("../blocks/lightsmith/src/pool.ts")
  const now = new Date(2026, 11, 11, 20, 10, 45)
  const minute = new Date(2026, 11, 11, 20, 10).getTime()
  const entries = [{ photo: { id: 1 } }, { photo: { id: 2 } }, { photo: { id: 3 } }]
  // The first press of the minute is stamped on the minute, as Notion will store it.
  const first = stamp(entries, now)
  assert.equal(first, minute)
  entries[1].chosen = new Date(first).toISOString()
  // A second press in the same minute, from any page, lands a minute later and so wins everywhere.
  const second = stamp(entries, now)
  assert.equal(second, minute + 60000)
  entries[2].chosen = new Date(second).toISOString()
  assert.equal(settle(entries, now, 0), 2)
  // The page that pressed first follows the later press of another page.
  assert.equal(settle(entries, now, 0, { id: 2, at: first }), 2)
  // Yesterday's choices don't push today's stamps on.
  assert.equal(stamp([{ photo: { id: 1 }, chosen: new Date(2026, 11, 10, 23, 59).toISOString() }], now), minute)
})

test("no page relies on a form: Notion's sandbox blocks form submission", async () => {
  for (const block of ["lightsmith", "daybreak"]) {
    const dir = new URL(`../blocks/${block}/src/`, import.meta.url)
    for (const file of await readdir(dir)) {
      if (!file.endsWith(".tsx")) continue
      const source = await readFile(new URL(file, dir), "utf8")
      assert.ok(!/<form[\s>]|onSubmit=/.test(source), `${block}/${file} uses a form`)
    }
  }
})


// ── Home, growth and videos ──────────────────────────────────────────────────

test("the home line names what is in motion, most pressing first, and says so when nothing is", async () => {
  const { homeLine } = await import("../blocks/lightsmith/src/glance.ts")
  const board = (counts) => Object.fromEntries(["ideas", "drafts", "held", "queued", "failed", "published"].map((key) => [key, Array.from({ length: counts[key] ?? 0 }, (_, id) => ({ id }))]))
  assert.equal(homeLine(board({ queued: 2, drafts: 3 })), "Two posts going out, three in draft.")
  assert.equal(homeLine(board({ failed: 1, queued: 1 })), "One post needs a look, one going out.")
  assert.equal(homeLine(board({ drafts: 1 })), "One post in draft.")
  assert.equal(homeLine(board({ ideas: 4, held: 1 })), "Nothing in motion. Five ideas are waiting on the scratchpad.")
  assert.equal(homeLine(board({ published: 9 })), "Nothing in motion. A clear desk.")
})

test("a figure is compared with the period before in plain words, and only when there was one", async () => {
  const { changeText } = await import("../blocks/lightsmith/src/glance.ts")
  assert.equal(changeText(124, 100), "up 24%")
  assert.equal(changeText(92, 100), "down 8%")
  assert.equal(changeText(101, 100), "level")
  assert.equal(changeText(50, 0), "")
})

test("the weeks start on Monday, end with this week, and count only posts that went out", async () => {
  const { byWeek, compare, comparedLine } = await import("../blocks/lightsmith/src/glance.ts")
  const { toResults } = await import("../blocks/lightsmith/src/posts.ts")
  const row = (id, publishedAt, impressions, status = "sent") => ({ id, propertiesByKey: { title: id, status, publishedAt, impressions, engagement: 2 } })
  // Sunday 13 December 2026: the week in progress began on Monday the 7th.
  const now = new Date(2026, 11, 13, 12)
  const results = toResults([row("a", "2026-12-08T09:00:00", 100), row("b", "2026-12-13T09:00:00", 50), row("c", "2026-12-01T09:00:00", 30), row("d", "2026-12-09T09:00:00", 999, "draft"), row("e", "2026-10-20T09:00:00", 40)])
  const weeks = byWeek(results, now, 4)
  assert.deepEqual(weeks.map((week) => week.start), ["2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"])
  assert.deepEqual(weeks.map((week) => week.impressions), [0, 0, 30, 150])
  assert.equal(weeks[3].posts, 2)
  const compared = compare(results, now, 30)
  // The same count as the figures at the top of the page, which include a draft with a date.
  assert.equal(compared.now.posts, 4)
  assert.equal(compared.before.posts, 1)
  assert.equal(comparedLine({ now: { posts: 6, impressions: 1240, engagement: 3 }, before: { posts: 5, impressions: 1000, engagement: 3.05 } }), "Seen up 24%, engagement level, posts up 20% on the 30 days before.")
  assert.equal(comparedLine({ now: { posts: 2, impressions: 10, engagement: 1 }, before: { posts: 0, impressions: 0, engagement: 0 } }), "Nothing went out in the 30 days before, so there is nothing to compare with yet.")
})

test("a post's growth is one point a day that never falls, and needs two days to be a line", async () => {
  const { growthOf, growthNote, toSnapshots, shortDay } = await import("../blocks/lightsmith/src/snapshots.ts")
  const snap = (capturedAt, impressions, reactions) => ({ id: capturedAt + impressions, propertiesByKey: { capturedAt, impressions, reactions } })
  const growth = growthOf(toSnapshots([snap("2026-12-03", 300), snap("2026-12-01", 100), snap("2026-12-02", 240), snap("2026-12-02", 250), snap("2026-12-04", 290), snap("", 5)]))
  assert.equal(growth.measure, "impressions")
  assert.deepEqual(growth.points, [
    { day: "2026-12-01", value: 100 },
    { day: "2026-12-02", value: 250 },
    { day: "2026-12-03", value: 300 },
    { day: "2026-12-04", value: 300 },
  ])
  assert.equal(growthOf(toSnapshots([snap("2026-12-01", 100)])), undefined)
  // A network with no impressions is drawn from its reactions.
  assert.equal(growthOf(toSnapshots([snap("2026-12-01", undefined, 2), snap("2026-12-02", undefined, 5)])).measure, "reactions")
  const day = (n) => `2026-12-${String(n).padStart(2, "0")}`
  const spike = growthOf(toSnapshots([100, 900, 950, 960, 970, 980, 990, 1000].map((value, index) => snap(day(index + 1), value))))
  assert.equal(growthNote(spike), "Most of it came on the first day.")
  const climb = growthOf(toSnapshots([100, 200, 300, 400, 500, 600, 700, 800].map((value, index) => snap(day(index + 1), value))))
  assert.equal(growthNote(climb), "Still climbing.")
  assert.equal(shortDay("2026-12-03"), "3 Dec")
})

test("videos are sorted into ideas, in the making and done, and a circle walks only steps the database has", async () => {
  const { toVideos, planVideos, nextVideoStep, bySeries, VIDEO_STEPS } = await import("../blocks/lightsmith/src/videoPlan.ts")
  const row = (id, status, extra = {}) => ({ id, propertiesByKey: { title: id, status, ...extra } })
  const plan = planVideos(
    toVideos([
      row("idea", "Idea Log"),
      row("odd", "Something new"),
      row("script", "In Progress - Script/Concept", { epic: "Engines" }),
      row("late shoot", "In Progress - shoot", { shootDate: "2027-01-09" }),
      row("early shoot", "In Progress - shoot", { shootDate: "2026-12-16", epic: "Engines" }),
      row("done", "Completed"),
      row("dropped", "Cancelled"),
      row("paused", "On Hold"),
    ])
  )
  assert.deepEqual(plan.ideas.map((video) => video.id), ["idea", "odd"])
  assert.deepEqual(plan.making.map((video) => video.id), ["early shoot", "late shoot", "script"])
  assert.deepEqual(plan.done.map((video) => video.id), ["done"])
  assert.deepEqual(bySeries(plan.making).map((group) => group.epic), ["Engines", ""])
  assert.equal(nextVideoStep("Idea Log").status, "Planned")
  assert.equal(nextVideoStep("Completed").status, "Idea Log")
  assert.equal(nextVideoStep("Idea Log", ["Idea Log", "In Progress - shoot", "Completed"]).status, "In Progress - shoot")
  assert.equal(toVideos([row("", "Idea Log")])[0].title, "Untitled video")
  assert.equal(VIDEO_STEPS.length, 6)
})

test("Lightsmith only reads snapshots, and may add and archive a video", () => {
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8")
  const section = source.slice(source.indexOf('worker.customBlock("content"'))
  assert.match(section, /"page\.read", resource: "data_source:snapshots"/)
  assert.doesNotMatch(section, /"page\.(update|insert|archive)", resource: "data_source:snapshots"/)
  assert.match(section, /"page\.insert", resource: "data_source:videos"/)
  assert.match(section, /"page\.archive", resource: \[[^\]]*"data_source:videos"/)
})

// ── Story builder ────────────────────────────────────────────────────────────

test("campaigns are read in their numbered order, and an unplaced post falls in by date", async () => {
  const { storiesOf, looseOf } = await import("../blocks/lightsmith/src/story.ts")
  const post = (id, campaign, storyOrder, publishAt) => ({ id, campaign, storyOrder, publishAt })
  const posts = [post("b", "Launch", 2), post("late", "Launch", undefined, "2026-12-20"), post("a", "Launch", 1), post("early", "Launch", undefined, "2026-12-15"), post("z", "autumn", 1), post("free", "")]
  const stories = storiesOf(posts, ["New one", "Launch"])
  assert.deepEqual(stories.map((story) => story.name), ["autumn", "Launch", "New one"])
  assert.deepEqual(stories[1].posts.map((entry) => entry.id), ["a", "b", "early", "late"])
  assert.deepEqual(stories[2].posts, [])
  assert.deepEqual(looseOf(posts).map((entry) => entry.id), ["free"])
})

test("dropping a post saves only what changed, within a campaign and across to another", async () => {
  const { arrange, takeOut, withWrites, storiesOf } = await import("../blocks/lightsmith/src/story.ts")
  const post = (id, campaign, storyOrder) => ({ id, campaign, storyOrder })
  const posts = [post("a", "Launch", 1), post("b", "Launch", 2), post("c", "Launch", 3), post("x", "Other", 1), post("free", "")]
  // Where it already is: nothing to save.
  assert.deepEqual(arrange(posts, "b", "Launch", 1), [])
  // Last to first: all three are renumbered.
  assert.deepEqual(arrange(posts, "c", "Launch", 0), [
    { id: "c", campaign: "Launch", storyOrder: 1 },
    { id: "a", campaign: "Launch", storyOrder: 2 },
    { id: "b", campaign: "Launch", storyOrder: 3 },
  ])
  // Across: the post takes the new campaign's name, and only posts after it move down.
  const across = arrange(posts, "x", "Launch", 1)
  assert.deepEqual(across, [
    { id: "x", campaign: "Launch", storyOrder: 2 },
    { id: "b", campaign: "Launch", storyOrder: 3 },
    { id: "c", campaign: "Launch", storyOrder: 4 },
  ])
  // A loose post dropped past the end lands last.
  assert.deepEqual(arrange(posts, "free", "Launch", 99), [{ id: "free", campaign: "Launch", storyOrder: 4 }])
  assert.deepEqual(arrange(posts, "nobody", "Launch", 0), [])
  assert.deepEqual(takeOut(posts, "a"), [{ id: "a", campaign: "", storyOrder: undefined }])
  assert.deepEqual(takeOut(posts, "free"), [])
  // What the page shows while Notion catches up.
  const shown = withWrites(posts, Object.fromEntries(across.map((write) => [write.id, write])))
  assert.deepEqual(storiesOf(shown).find((story) => story.name === "Launch").posts.map((entry) => entry.id), ["a", "x", "b", "c"])
  assert.equal(storiesOf(shown).some((story) => story.name === "Other"), false)
})

test("at most two campaigns are on screen, and a third replaces the one up longest", async () => {
  const { toggleShown } = await import("../blocks/lightsmith/src/story.ts")
  assert.deepEqual(toggleShown([], "A"), ["A"])
  assert.deepEqual(toggleShown(["A"], "B"), ["A", "B"])
  assert.deepEqual(toggleShown(["A", "B"], "C"), ["B", "C"])
  assert.deepEqual(toggleShown(["A", "B"], "A"), ["B"])
})

test("the second shade follows the photograph: none over a dark band, enough over a bright one, and only there", async () => {
  const { shadeOf, FAINT_INK, SECOND_SHADE, FIRST_SHADE } = await import("../blocks/lightsmith/src/backdrop.ts")
  const { COLS, ROWS, contrastOn } = await import("../blocks/lightsmith/src/shade.ts")
  const flat = (value) => Array.from({ length: COLS * ROWS }, () => value)
  const together = (base, share) => 1 - (1 - base) * (1 - SECOND_SHADE * share)

  assert.deepEqual(shadeOf(flat(0.01)), [0, 0, 0, 0, 0])

  // On white every band gets what its own first shade lacks, and the smallest words pass.
  const white = shadeOf(flat(1))
  assert.equal(white.length, ROWS + 1)
  FIRST_SHADE.forEach((base, row) => {
    const least = Math.min(white[row], white[row + 1])
    assert.ok(least > 0.7 && least <= 1)
    assert.ok(contrastOn(1, together(base, least), FAINT_INK) >= 4.49, `band ${row} on white`)
  })

  // A white sky over dark land: shaded at the top, fading out by the middle, clear below.
  const sky = shadeOf(flat(0.01).map((value, at) => (at < COLS ? 1 : value)))
  assert.ok(sky[0] > 0.7 && sky[1] > 0.7)
  assert.deepEqual(sky.slice(2), [0, 0, 0])
  // Snow along the foot: the other way up.
  const snow = shadeOf(flat(0.01).map((value, at) => (at >= COLS * (ROWS - 1) ? 1 : value)))
  assert.deepEqual(snow.slice(0, 3), [0, 0, 0])
  assert.ok(snow[3] > 0.7 && snow[4] > 0.7)

  // A middling photograph gets just enough.
  const some = shadeOf(flat(0.35))[2]
  assert.ok(some > 0 && some < 1)
  assert.ok(contrastOn(0.35, together(FIRST_SHADE[1], some), FAINT_INK) >= 4.49)
  // At its fullest the two shades pass on pure white with room to spare.
  assert.ok(contrastOn(1, together(Math.min(...FIRST_SHADE), 1), FAINT_INK) > 4.9)
})

test("the first shade in the stylesheet is the one backdrop.ts counts on", async () => {
  const { FIRST_SHADE } = await import("../blocks/lightsmith/src/backdrop.ts")
  const css = readFileSync(new URL("../blocks/lightsmith/src/index.css", import.meta.url), "utf8").replace(/\r\n/g, "\n")
  const rule = /\.content \.backdrop-shade \{\n([^}]+)\}/.exec(css)[1]
  const stops = [...rule.matchAll(/rgba\(10, 14, 20, ([\d.]+)\)(?: (\d+)%)?/g)].map((match) => [Number(match[1]), match[2]])
  const flat = stops.at(-1)[0]
  const fade = stops.slice(0, -1).map(([alpha, at], index, all) => [alpha, at === undefined ? (index === 0 ? 0 : 100) : Number(at)])
  const at = (y) => {
    const next = fade.findIndex(([, stop]) => stop >= y)
    if (next <= 0) return fade[0][0]
    const [a, from] = fade[next - 1]
    const [b, to] = fade[next]
    return a + ((b - a) * (y - from)) / (to - from)
  }
  FIRST_SHADE.forEach((base, row) => {
    let least = 1
    for (let y = row * 25; y <= (row + 1) * 25; y++) least = Math.min(least, 1 - (1 - at(y)) * (1 - flat))
    assert.ok(least >= base - 0.005, `band ${row}: the first shade is ${least.toFixed(3)}, backdrop.ts counts on ${base}`)
  })
  assert.match(css, /rgb\(10 14 20 \/ calc\(0\.5 \* var\(--pale-4\)\)\)/)
})

test("a view says nothing for the first second of fetching, then one line; a failed read says what to do", async () => {
  const { quietFor, SILENT, LOADING_GRACE } = await import("../blocks/lightsmith/src/states.ts")
  const words = { fetching: "Fetching…", failed: "Can't be read." }
  assert.equal(LOADING_GRACE, 1000)
  assert.equal(quietFor({ loading: true, late: false, failed: false, have: false }, words), SILENT)
  assert.equal(SILENT.trim(), "", "the silent line must show nothing")
  assert.ok(SILENT.length > 0, "and still hold its height")
  assert.equal(quietFor({ loading: true, late: true, failed: false, have: false }, words), "Fetching…")
  assert.equal(quietFor({ loading: false, late: false, failed: true, have: false }, words), "Can't be read.")
  // Rows on screen are never replaced by a line, whatever else is going on.
  assert.equal(quietFor({ loading: true, late: true, failed: true, have: true }, words), null)
  // The read came back empty: the view's own empty state takes over.
  assert.equal(quietFor({ loading: false, late: false, failed: false, have: false }, words), null)
})

test("Home shows the videos furthest along, or says how many ideas are waiting", async () => {
  const { homeVideos, toVideos, videoNote } = await import("../blocks/lightsmith/src/videoPlan.ts")
  const row = (id, title, status, extra = {}) => ({ id, propertiesByKey: { title, status, ...extra } })
  const ideasOnly = toVideos([row("a", "New Video", "Idea Log"), row("b", "New Video", "Idea Log")])
  assert.deepEqual(homeVideos(ideasOnly), { shown: [], making: 0, ideas: 2, line: "2 video ideas waiting. None is planned yet." })
  assert.equal(homeVideos([]).line, "Videos you are planning show here.")

  const some = toVideos([
    row("a", "An idea", "Idea Log"),
    row("b", "Planned one", "Planned"),
    row("c", "Being cut", "In Progress - Editing", { date: "2026-12-20" }),
    row("d", "Being filmed", "In Progress - shoot", { shootDate: "2026-12-18" }),
    row("e", "Being written", "In Progress - Script/Concept"),
    row("f", "Finished", "Completed"),
    row("g", "Dropped", "Cancelled"),
  ])
  const home = homeVideos(some)
  assert.deepEqual(home.shown.map((video) => video.title), ["Being cut", "Being filmed", "Being written"])
  assert.equal(home.making, 4)
  assert.equal(home.line, "")
  const day = (iso) => iso.slice(8)
  assert.equal(videoNote(home.shown[0], day), "Edit · 20")
  assert.equal(videoNote(home.shown[1], day), "Shoot · Shoot 18")
})

test("a card can be dropped into Drafting and On hold, and the other columns say why not", async () => {
  const { boardDrop, boardMoves, isLoose, settled, withStatuses } = await import("../blocks/lightsmith/src/posts.ts")
  assert.deepEqual(boardDrop("drafts"), { status: "Drafting" })
  assert.deepEqual(boardDrop("held"), { status: "On Hold" })
  for (const column of ["queued", "published", "failed"]) assert.ok("refuse" in boardDrop(column), column)

  // A post handed to the scheduler, or sent, stays put: changing its row would not stop it going out.
  assert.equal(isLoose({ status: "Drafting", handedOver: false }), true)
  assert.equal(isLoose({ status: "Scheduled", handedOver: true }), false)
  assert.equal(isLoose({ status: "Published", handedOver: true }), false)
  assert.equal(isLoose({ status: "Failed", handedOver: false }), true)
  assert.deepEqual(boardMoves({ status: "Scheduled", handedOver: true }), [])
  assert.deepEqual(boardMoves({ status: "Drafting", handedOver: false }).map((move) => move.label), ["To on hold"])
  assert.deepEqual(boardMoves({ status: "On Hold", handedOver: false }).map((move) => move.label), ["To drafting"])
  assert.deepEqual(boardMoves({ status: "Failed", handedOver: false }).map((move) => move.column), ["drafts", "held"])

  // A move shows at once, and is let go of when Notion's own status has caught up.
  const posts = [{ id: "a", status: "Drafting" }, { id: "b", status: "On Hold" }]
  assert.deepEqual(withStatuses(posts, { a: "On Hold" }).map((post) => post.status), ["On Hold", "On Hold"])
  assert.deepEqual(settled(posts, { a: "On Hold", b: "On Hold" }), ["b"])
})

test("a campaign is renamed on every post in it, and a name another campaign has is refused", async () => {
  const { renameWrites, membersOf, disbandWrites } = await import("../blocks/lightsmith/src/story.ts")
  const posts = [
    { id: "a", campaign: "Launch", storyOrder: 1 },
    { id: "b", campaign: "Launch", storyOrder: 2 },
    { id: "c", campaign: "Other", storyOrder: 1 },
    { id: "d", campaign: "" },
  ]
  assert.deepEqual(renameWrites(posts, "Launch", " Spring launch "), [
    { id: "a", campaign: "Spring launch", storyOrder: 1 },
    { id: "b", campaign: "Spring launch", storyOrder: 2 },
  ])
  assert.deepEqual(renameWrites(posts, "Launch", "Launch"), [])
  assert.deepEqual(renameWrites(posts, "Launch", "   "), [])
  assert.equal(renameWrites(posts, "Launch", "other"), null)
  assert.equal(renameWrites(posts, "Launch", "Empty one", ["empty One"]), null)
  // Changing only the case of its own name is allowed.
  assert.deepEqual(renameWrites(posts, "Launch", "LAUNCH").map((write) => write.campaign), ["LAUNCH", "LAUNCH"])
  // What to write back to undo it.
  assert.deepEqual(membersOf(posts, "Launch"), [
    { id: "a", campaign: "Launch", storyOrder: 1 },
    { id: "b", campaign: "Launch", storyOrder: 2 },
  ])
  // Removing a campaign empties it and deletes nothing.
  assert.deepEqual(disbandWrites(posts, "Launch"), [
    { id: "a", campaign: "", storyOrder: undefined },
    { id: "b", campaign: "", storyOrder: undefined },
  ])
  assert.deepEqual(disbandWrites(posts, "Nobody"), [])
})

test("campaigns keep the order they were arranged in, and a new one goes after by name", async () => {
  const { inSavedOrder, moveCampaign, renamedIn, freshName } = await import("../blocks/lightsmith/src/story.ts")
  const stories = [{ name: "Alpha" }, { name: "Beta" }, { name: "Gamma" }, { name: "Delta" }]
  assert.deepEqual(inSavedOrder(stories, ["Gamma", "Alpha"]).map((story) => story.name), ["Gamma", "Alpha", "Beta", "Delta"])
  assert.deepEqual(inSavedOrder(stories, []).map((story) => story.name), ["Alpha", "Beta", "Delta", "Gamma"])
  assert.deepEqual(moveCampaign(["A", "B", "C"], "C", 0), ["C", "A", "B"])
  assert.deepEqual(moveCampaign(["A", "B", "C"], "A", 1), ["B", "A", "C"])
  assert.deepEqual(moveCampaign(["A", "B", "C"], "A", 9), ["B", "C", "A"])
  assert.deepEqual(moveCampaign(["A", "B"], "Z", 0), ["A", "B"])
  assert.deepEqual(renamedIn(["A", "B"], "B", "Bee"), ["A", "Bee"])
  assert.equal(freshName(["Launch"]), "New campaign")
  assert.equal(freshName(["new campaign", "New campaign 2"]), "New campaign 3")
})

// ── Periods, what has gone out, and the calendar ────────────────────────────

import { byDay, campaignsOf, channelsOf, monthGrid, moved, movedRate, narrow, planByDay, pointsFor, ranked, sentList, spansOf, within } from "../blocks/lightsmith/src/periods.ts"

const sentResult = (id, publishedAt, more = {}) => ({
  id,
  title: id,
  service: "linkedin",
  channel: "Personal Linkedin (me)",
  status: "sent",
  publishedAt,
  impressions: 100,
  engagement: 2,
  hasEngagement: true,
  hasImpressions: true,
  bufferId: `b-${id}`,
  postText: `words of ${id}`,
  reactions: 1,
  comments: 0,
  ...more,
})

test("a period is cut into spans that meet end to end, and the one before it stops where it starts", () => {
  const now = new Date(2026, 11, 14, 15, 0)
  for (const [key, count] of [["30d", 30], ["13w", 13], ["12m", 12]]) {
    const spans = spansOf(key, now)
    const before = spansOf(key, now, 1)
    assert.equal(spans.length, count)
    assert.equal(before.length, count)
    spans.forEach((span, index) => index > 0 && assert.equal(span.start, spans[index - 1].end))
    assert.equal(before[count - 1].end, spans[0].start, `${key}: the period before runs up to this one`)
    assert.ok(spans[count - 1].start <= now.getTime() && now.getTime() < spans[count - 1].end, `${key}: now is in the last span`)
    assert.equal(spans.filter((span) => span.current).length, 1)
    assert.equal(before.filter((span) => span.current).length, 0)
  }
  assert.equal(spansOf("13w", now)[12].key, "2026-12-14", "weeks start on Monday")
})

test("each point on the chart holds only what went out in its span", () => {
  const now = new Date(2026, 11, 14, 15, 0)
  const results = [sentResult("a", "2026-12-14T09:00:00"), sentResult("b", "2026-12-01"), sentResult("c", "2026-10-01T09:00:00"), sentResult("d", "2026-12-10T09:00:00", { status: "draft" })]
  const spans = spansOf("30d", now)
  assert.deepEqual(within(results, spans).map((result) => result.id), ["a", "b"])
  const points = pointsFor(results, spans)
  assert.equal(points.length, 30)
  assert.equal(points[29].posts, 1)
  assert.equal(points.find((point) => point.key === "2026-12-01").posts, 1, "a bare day lands on its own day")
  assert.equal(points.reduce((sum, point) => sum + point.posts, 0), 2)
  assert.equal(points[0].engagement, undefined, "an empty day has no rate, not a rate of zero")
})

test("a change on a small number is given as a difference, not a percentage", () => {
  assert.equal(moved(5, 8, 10), "−3")
  assert.equal(moved(10, 7, 10), "+3")
  assert.equal(moved(7, 7, 10), "level")
  assert.equal(moved(150, 100, 10), "up 50%")
  assert.equal(moved(36, 100, 10), "down 64%")
  assert.equal(moved(101, 100, 10), "level")
  assert.equal(moved(12, 0, 10), "", "nothing before, nothing to compare")
  assert.equal(movedRate(4.6, 4.2), "+0.4 pts")
  assert.equal(movedRate(3, 4.2), "−1.2 pts")
  assert.equal(movedRate(4.21, 4.2), "level")
  assert.equal(movedRate(undefined, 4.2), "")
})

test("analytics can be narrowed to a channel or a campaign", () => {
  const posts = [
    { id: "p1", bufferIds: "LinkedIn=b-a\nX=b-b", campaign: "Launch" },
    { id: "p2", bufferIds: "b-c", campaign: "" },
  ]
  const results = [sentResult("a", "2026-12-01"), sentResult("b", "2026-12-01", { channel: "X (me)" }), sentResult("c", "2026-12-02"), sentResult("d", "2026-12-03")]
  assert.deepEqual(channelsOf(results), ["Personal Linkedin (me)", "X (me)"])
  assert.deepEqual(campaignsOf(results, posts), ["Launch"])
  assert.deepEqual(narrow(results, posts, "", "Launch").map((result) => result.id), ["a", "b"])
  assert.deepEqual(narrow(results, posts, "X (me)", "Launch").map((result) => result.id), ["b"])
  assert.deepEqual(narrow(results, posts, "X (me)", "").map((result) => result.id), ["b"])
  assert.equal(narrow(results, posts, "", "").length, 4)
})

test("the best posts follow the figure that is chosen", () => {
  const results = [
    sentResult("seen", "2026-12-01", { impressions: 900, engagement: 1, reactions: 2 }),
    sentResult("engaging", "2026-12-02", { impressions: 80, engagement: 9, reactions: 5 }),
    sentResult("fluke", "2026-12-03", { impressions: 3, engagement: 66, reactions: 0 }),
    sentResult("loved", "2026-12-04", { impressions: 200, engagement: 3, reactions: 40 }),
  ]
  assert.deepEqual(ranked(results, "impressions").map((result) => result.id), ["seen", "loved", "engaging", "fluke"])
  assert.deepEqual(ranked(results, "engagement").map((result) => result.id), ["engaging", "loved", "seen"], "a rate from three views is left out")
  assert.deepEqual(ranked(results, "posts").map((result) => result.id), ["loved", "engaging", "seen"])
})

test("what has gone out is listed once a post, newest first, under its day", () => {
  const now = new Date(2026, 11, 14, 15, 0)
  const published = [
    { id: "p1", title: "", copy: "Written here", channels: ["Personal Linkedin (me)", "X (me)"], sentAt: "2026-12-14T09:19:00", bufferIds: "b-a\nb-b", postUrl: "https://example.com/1" },
    { id: "p2", title: "No figures yet", copy: "", channels: ["X (me)"], sentAt: "2026-12-13T08:00:00", bufferIds: "b-none" },
  ]
  const results = [
    sentResult("a", "2026-12-14T09:19:30", { impressions: 50, reactions: 2 }),
    sentResult("b", "2026-12-14T09:19:40", { channel: "X (me)", impressions: 20, reactions: 1, reposts: 3, hasEngagement: false }),
    sentResult("native", "2026-12-13T18:00:00", { bufferId: "", url: "https://example.com/n" }),
  ]
  const sent = sentList(published, results)
  assert.deepEqual(sent.map((entry) => entry.key), ["p1", "native", "p2"])
  assert.equal(sent[0].impressions, 70)
  assert.equal(sent[0].reactions, 3)
  assert.equal(sent[0].reposts, 3)
  assert.equal(sent[0].engagement, 2, "the rate is the mean of the channels that report one")
  assert.equal(sent[0].words, "Written here")
  assert.equal(sent[1].words, "words of native")
  assert.equal(sent[2].results.length, 0)
  assert.equal(sent[2].words, "No figures yet")
  const days = byDay(sent, now)
  assert.deepEqual(days.map((day) => [day.label, day.entries.length]), [["Today", 1], ["Yesterday", 2]])
})

test("the calendar's weeks start on Monday and cover the whole month", () => {
  const weeks = monthGrid(2026, 11, new Date(2026, 11, 14))
  assert.equal(weeks[0][0].iso, "2026-11-30")
  assert.equal(weeks[weeks.length - 1][6].iso, "2027-01-03")
  assert.equal(weeks.length, 5)
  assert.equal(weeks.flat().filter((day) => day.inMonth).length, 31)
  assert.deepEqual(weeks.flat().filter((day) => day.today).map((day) => day.iso), ["2026-12-14"])
  assert.equal(monthGrid(2027, 1, new Date(2026, 11, 14)).length, 4, "February 2027 starts on a Monday and fits four weeks")
})

test("the calendar puts each post on its day, earliest first", () => {
  const board = {
    drafts: [{ id: "d", publishAt: "2026-12-16" }, { id: "none" }],
    held: [],
    queued: [{ id: "late", publishAt: "2026-12-16T17:00:00" }, { id: "early", publishAt: "2026-12-16T08:30:00" }],
    published: [{ id: "out", sentAt: "2026-12-12T21:19:00", publishAt: "2026-12-12T21:00:00" }],
  }
  const days = planByDay(board)
  assert.deepEqual(days.get("2026-12-16").map((item) => [item.post.id, item.kind, item.time]), [["early", "queued", "08:30"], ["d", "draft", ""], ["late", "queued", "17:00"]])
  assert.deepEqual(days.get("2026-12-12").map((item) => [item.post.id, item.kind, item.time]), [["out", "sent", "21:19"]])
  assert.equal([...days.keys()].length, 2)
})
