import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const PAGES = ["blocks/daybreak/src", "blocks/lightsmith/src", "workers/weave/blocks/weave/src"]
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n")

test("every page has the same selection files", () => {
  for (const file of ["pick.ts", "Picker.tsx", "pick.css"]) {
    const first = read(`${PAGES[0]}/${file}`)
    for (const page of PAGES.slice(1)) assert.equal(read(`${page}/${file}`), first, `${page}/${file}`)
  }
})

test("a drawn box chooses what it touches, whichever way it is drawn", async () => {
  const { boxOf, hits, overlaps } = await import("../blocks/daybreak/src/pick.ts")
  const rows = [0, 1, 2, 3].map((at) => ({ id: `r${at}`, box: { left: 40, right: 400, top: at * 40, bottom: at * 40 + 36 } }))
  assert.deepEqual(hits(boxOf(500, 130, 300, 50), rows), ["r1", "r2", "r3"])
  assert.deepEqual(hits(boxOf(300, 50, 500, 130), rows), ["r1", "r2", "r3"])
  assert.deepEqual(hits(boxOf(420, 0, 600, 200), rows), [], "a box beside the rows chooses none")
  assert.equal(overlaps({ left: 0, top: 0, right: 10, bottom: 10 }, { left: 10, top: 0, right: 20, bottom: 10 }), false, "edges that only meet don't count")
})

test("Shift takes a run, Ctrl adds or drops one", async () => {
  const { between, joined, toggled } = await import("../blocks/daybreak/src/pick.ts")
  const order = ["a", "b", "c", "d", "e"]
  assert.deepEqual(between(order, "b", "d"), ["b", "c", "d"])
  assert.deepEqual(between(order, "d", "b"), ["b", "c", "d"])
  assert.deepEqual(between(order, "gone", "c"), ["c"])
  assert.deepEqual(between(order, "a", "gone"), [])
  assert.deepEqual(toggled(["a", "b"], "b"), ["a"])
  assert.deepEqual(toggled(["a"], "c"), ["a", "c"])
  assert.deepEqual(joined(["a", "b"], ["b", "c"]), ["a", "b", "c"])
})

test("what is chosen is counted in its own words", async () => {
  const { counted } = await import("../blocks/daybreak/src/pick.ts")
  assert.equal(counted(["task"]), "1 task")
  assert.equal(counted(["task", "task", "task"]), "3 tasks")
  assert.equal(counted(["task", "document"]), "2 items")
})
