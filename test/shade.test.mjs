import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { COLS, ROWS, contrastOn, lightIn, lightOf, paleFor, shadeFor, thumbOf } from "../blocks/daybreak/src/shade.ts"

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n")

/** A picture of one flat colour, with an optional block of another. */
const picture = (width, height, colour, block) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = block && x >= block.x0 && x < block.x1 && y >= block.y0 && y < block.y1
      pixels.set([...(inside ? block.colour : colour), 255], (y * width + x) * 4)
    }
  }
  return pixels
}

test("every Daybreak page judges the photograph by the same rule: shade.ts is the same file", () => {
  assert.equal(read("../blocks/lightsmith/src/shade.ts"), read("../blocks/daybreak/src/shade.ts"))
  assert.equal(read("../workers/weave/blocks/weave/src/shade.ts"), read("../blocks/daybreak/src/shade.ts"))
})

test("a white picture is bright everywhere and a black one nowhere", () => {
  const white = lightOf(picture(48, 32, [255, 255, 255]), 48, 32, 1.5)
  const black = lightOf(picture(48, 32, [0, 0, 0]), 48, 32, 1.5)
  assert.equal(white.length, COLS * ROWS)
  assert.ok(white.every((value) => value > 0.99))
  assert.ok(black.every((value) => value === 0))
})

test("a bright sky on a dark picture is found at the top and not at the foot", () => {
  const light = lightOf(picture(48, 32, [12, 14, 18], { x0: 0, x1: 48, y0: 0, y1: 8, colour: [250, 250, 250] }), 48, 32, 1.5)
  assert.ok(lightIn(light, { left: 0, right: 1, top: 0, bottom: 0.2 }) > 0.9)
  assert.ok(lightIn(light, { left: 0, right: 1, top: 0.5, bottom: 1 }) < 0.02)
})

test("what the window crops away is not counted", () => {
  // A wide picture in a tall window: only the middle is shown, so white edges don't count.
  const pixels = picture(60, 20, [0, 0, 0], { x0: 0, x1: 10, y0: 0, y1: 20, colour: [255, 255, 255] })
  const light = lightOf(pixels, 60, 20, 1)
  assert.ok(light.every((value) => value === 0))
})

test("a small bright speck does not count, a patch does", () => {
  const speck = lightOf(picture(48, 32, [0, 0, 0], { x0: 2, x1: 3, y0: 2, y1: 3, colour: [255, 255, 255] }), 48, 32, 1.5)
  const patch = lightOf(picture(48, 32, [0, 0, 0], { x0: 0, x1: 8, y0: 0, y1: 4, colour: [255, 255, 255] }), 48, 32, 1.5)
  assert.equal(speck[0], 0)
  assert.ok(patch[0] > 0.99)
})

test("the shade asked for is just enough: the words reach the target and no more shade would be needed", () => {
  for (const light of [1, 0.6, 0.3, 0.1]) {
    for (const ink of [1, 0.84, 0.68]) {
      const shade = shadeFor(light, ink)
      assert.ok(contrastOn(light, shade, ink) >= 4.5 || shade === 1, `light ${light}, ink ${ink}`)
      if (shade > 0.01) assert.ok(contrastOn(light, shade - 0.01, ink) < 4.5)
    }
  }
  assert.equal(shadeFor(0.01, 1), 0)
  assert.ok(shadeFor(1, 1, 3) < shadeFor(1, 1, 4.5))
})

test("the second shade is shown only as far as the first falls short", () => {
  const layers = { base: 0.3, full: 0.6, ink: 0.84 }
  assert.equal(paleFor(0.02, layers), 0)
  const some = paleFor(0.4, layers)
  const all = paleFor(1, layers)
  assert.ok(some > 0 && some < all)
  assert.ok(all <= 1)
  // What the two layers come to is what the words need.
  const together = 1 - (1 - layers.base) * (1 - layers.full * some)
  assert.ok(Math.abs(together - shadeFor(0.4, layers.ink)) < 0.001)
})

test("an Unsplash picture is read from a small copy, others as they are", () => {
  const small = new URL(thumbOf("https://images.unsplash.com/photo-1?w=2400&q=80&fit=max"))
  assert.equal(small.searchParams.get("w"), "64")
  assert.equal(small.searchParams.get("fit"), "max")
  assert.equal(thumbOf("/assets/12.webp"), "/assets/12.webp")
})
