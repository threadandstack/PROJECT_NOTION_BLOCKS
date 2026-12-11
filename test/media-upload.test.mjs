import assert from "node:assert/strict"
import test from "node:test"
import { decodedLength, MAX_BYTES, parseUpload, safeName } from "../src/media-upload.ts"

const decode = (data) => new Uint8Array(Buffer.from(data, "base64"))
const page = "00000000-0000-4000-8000-000000000001"
const body = (over = {}) => JSON.stringify({ pageId: page, name: "My photo.JPEG", type: "image/jpeg", data: Buffer.from("hello").toString("base64"), ...over })

test("a picture sent by the page is read, with a safe name", () => {
  const parsed = parseUpload(body(), decode)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.upload.pageId, page)
  assert.equal(parsed.upload.name, "My photo.jpg")
  assert.equal(Buffer.from(parsed.upload.bytes).toString(), "hello")
})

test("what isn't a picture for a post is refused", () => {
  assert.equal(parseUpload("not json", decode).ok, false)
  assert.equal(parseUpload(body({ pageId: "../etc" }), decode).ok, false)
  assert.equal(parseUpload(body({ type: "image/svg+xml" }), decode).ok, false)
  assert.equal(parseUpload(body({ type: "application/pdf" }), decode).ok, false)
  assert.equal(parseUpload(body({ data: "" }), decode).ok, false)
  assert.equal(parseUpload(body({ data: "not base64!" }), decode).ok, false)
})

test("a picture over the limit is refused before it is decoded", () => {
  const data = "A".repeat(Math.ceil(((MAX_BYTES + 3) * 4) / 3))
  let decoded = false
  const parsed = parseUpload(body({ data }), () => ((decoded = true), new Uint8Array()))
  assert.equal(parsed.ok, false)
  assert.equal(decoded, false)
})

test("names lose anything a path could trip on, and sizes are counted without decoding", () => {
  assert.equal(safeName("../../a/b?.png", "image/png"), "ab.png")
  assert.equal(safeName("", "image/webp"), "picture.webp")
  assert.equal(decodedLength(Buffer.from("hello").toString("base64")), 5)
})
