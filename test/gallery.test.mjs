import assert from "node:assert/strict"
import { readdir, readFile } from "node:fs/promises"
import test from "node:test"
import {
  columnCount,
  DEFAULT_SETTINGS,
  formatDate,
  isImageFile,
  masonry,
  readSettings,
  sameSettings,
  tagsOf,
  toPhotos,
  visiblePhotos,
  wrapIndex,
  writeSettings,
} from "../blocks/gallery/src/gallery.ts"

const blockDir = new URL("../blocks/gallery/src/", import.meta.url)

const file = (name, url = `https://prod-files.notion.so/abc/${name}?sig=1`) => ({ name, url, hosted: true })
const row = (id, values) => ({ id, propertiesByKey: values })

// ── Reading photos ─────────────────────────────────────────────────────────

test("every image in a row becomes a photo; other files are left out", () => {
  const photos = toPhotos([
    row("r1", { name: "Shoreditch", photo: [file("one.JPG"), file("notes.pdf"), file("two.webp")], tags: ["Night"] }),
  ])
  assert.deepEqual(
    photos.map((photo) => [photo.id, photo.name, photo.tags]),
    [
      ["r1:0", "Shoreditch", ["Night"]],
      ["r1:2", "Shoreditch", ["Night"]],
    ]
  )
})

test("knows image files by their name, or failing that their link", () => {
  assert.equal(isImageFile({ name: "photo.jpeg", url: "https://x/y" }), true)
  assert.equal(isImageFile({ name: "brief.pdf", url: "https://x/y" }), false)
  assert.equal(isImageFile({ name: "", url: "https://cdn.example.com/a/b.png?w=200" }), true)
  // No extension anywhere: tried, and dropped later if it fails to load.
  assert.equal(isImageFile({ name: "Untitled", url: "https://images.example.com/photo/123" }), true)
})

test("newest photos first; undated ones after, in the database's order", () => {
  const photos = toPhotos([
    row("a", { name: "A", photo: [file("a.jpg")] }),
    row("b", { name: "B", photo: [file("b.jpg")], date: { start_date: "2026-03-01" } }),
    row("c", { name: "C", photo: [file("c.jpg")] }),
    row("d", { name: "D", photo: [file("d.jpg")], date: { start_date: "2026-11-20" } }),
  ])
  assert.deepEqual(photos.map((photo) => photo.name), ["D", "B", "A", "C"])
})

test("a row with no photo, or an empty one, shows nothing", () => {
  assert.deepEqual(toPhotos([row("a", { name: "No image" }), row("b", { photo: [] })]), [])
})

// ── Choosing photos ────────────────────────────────────────────────────────

test("shows every photo, or only those with any chosen tag", () => {
  const photos = toPhotos([
    row("a", { photo: [file("a.jpg")], tags: ["Night", "Event"] }),
    row("b", { photo: [file("b.jpg")], tags: ["Portrait"] }),
    row("c", { photo: [file("c.jpg")] }),
  ])
  assert.equal(visiblePhotos(photos, []).length, 3)
  assert.deepEqual(visiblePhotos(photos, ["night"]).map((photo) => photo.rowId), ["a"])
  assert.deepEqual(visiblePhotos(photos, ["Portrait", "Event"]).map((photo) => photo.rowId), ["a", "b"])
  assert.deepEqual(tagsOf(photos), ["Night", "Event", "Portrait"])
})

// ── Masonry ────────────────────────────────────────────────────────────────

test("fits the number of columns to the width: one per ~240px, up to five", () => {
  assert.equal(columnCount(0), 1)
  assert.equal(columnCount(300), 1)
  assert.equal(columnCount(480), 2)
  assert.equal(columnCount(720), 3)
  assert.equal(columnCount(2400), 5)
})

test("deals each photo to the shortest column so the bottoms stay level", () => {
  // Heights in column widths: tall (1.5), wide (0.5), square (1). After three
  // photos both columns are 1.5 high; a tie goes to the first column.
  assert.deepEqual(masonry([1.5, 0.5, 1, 0.5], 2), [[0, 3], [1, 2]])
  assert.deepEqual(masonry([1, 1, 1], 3), [[0], [1], [2]])
  // Unknown shapes count as 3:4 until the photo loads.
  assert.deepEqual(masonry([undefined, 2, undefined], 2), [[0, 2], [1]])
})

test("arrows wrap round from the last photo to the first", () => {
  assert.equal(wrapIndex(5, 5), 0)
  assert.equal(wrapIndex(-1, 5), 4)
  assert.equal(wrapIndex(3, 0), 0)
})

test("writes dates the British way", () => {
  assert.equal(formatDate("2026-12-03"), "3 Dec 2026")
  assert.equal(formatDate(""), "")
  assert.equal(formatDate("soon"), "")
})

// ── Settings ───────────────────────────────────────────────────────────────

test("reads and writes the gallery's settings", () => {
  const settings = { layout: "slideshow", tags: ["Night"] }
  assert.deepEqual(readSettings(writeSettings(settings)), settings)
  assert.equal(writeSettings(DEFAULT_SETTINGS), '{"v":1,"layout":"masonry"}')
  assert.deepEqual(readSettings(undefined), DEFAULT_SETTINGS)
  assert.deepEqual(readSettings("not json"), DEFAULT_SETTINGS)
  assert.deepEqual(readSettings('{"v":1,"layout":"carousel","tags":[3,"",  "Night"]}'), { layout: "masonry", tags: ["Night"] })
  assert.equal(sameSettings({ layout: "masonry", tags: ["a"] }, { layout: "masonry", tags: ["a"] }), true)
  assert.equal(sameSettings({ layout: "masonry", tags: ["a"] }, { layout: "masonry", tags: [] }), false)
})

// ── Guards ─────────────────────────────────────────────────────────────────

test("the block uses no form elements and no execCommand", async () => {
  for (const name of await readdir(blockDir)) {
    if (!/\.tsx?$/.test(name)) continue
    const code = (await readFile(new URL(name, blockDir), "utf8")).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
    assert.doesNotMatch(code, /<form[\s>]/, `${name} renders a <form>`)
    assert.doesNotMatch(code, /type="submit"/, `${name} has a submit button`)
    assert.doesNotMatch(code, /execCommand\(/, `${name} calls execCommand`)
  }
})

test("nothing scrolls the Notion page around the block", async () => {
  // scrollIntoView reaches past the frame and moves the reader's page.
  for (const name of await readdir(blockDir)) {
    if (!/\.tsx?$/.test(name)) continue
    const code = (await readFile(new URL(name, blockDir), "utf8")).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
    assert.doesNotMatch(code, /scrollIntoView\(/, `${name} calls scrollIntoView`)
  }
})

test("the lightbox covers the part of the gallery on screen", async () => {
  const lightbox = await readFile(new URL("Lightbox.tsx", blockDir), "utf8")
  assert.match(lightbox, /useVisibleBand\(root, true\)/)
  assert.match(lightbox, /usePopoverSpace\(root, node\)/)
  const band = await readFile(new URL("useVisibleBand.ts", blockDir), "utf8")
  assert.match(band, /new IntersectionObserver/)
})

test("the gallery only reads photos, and never archives anything", async () => {
  const worker = await readFile(new URL("../src/index.ts", import.meta.url), "utf8")
  // Only the gallery's own declaration: later blocks have a "photos" source of their own.
  const from = worker.indexOf('worker.customBlock("gallery"')
  const gallery = worker.slice(from, worker.indexOf("worker.customBlock(", from + 1))
  assert.match(gallery, /\{ action: "page\.read", resource: "data_source:photos" \}/)
  assert.doesNotMatch(gallery, /page\.(insert|update|archive)", resource: "data_source:photos"/)
  assert.doesNotMatch(gallery, /page\.archive/)
  assert.match(gallery, /type: "files"/)
})
