/**
 * How much to darken the photograph behind the words.
 *
 * A photograph's one dominant colour says little about what sits behind any
 * given line: a dark picture can have a white sky, a pale one a dark
 * foreground. So the page looks at the picture itself. It reads a thumbnail,
 * cuts it to the part the window shows, and notes how bright each part is.
 * Each page then asks how bright it is behind its own words and darkens just
 * enough for them to be read there, and no more.
 *
 * This file is the same, word for word, in every Daybreak page (a test holds
 * the copies identical), so the pages agree on the rule.
 */

/** The window is judged in this many parts across and down. */
export const COLS = 6
export const ROWS = 4

/** The brightness of each part, row by row from the top left: 0 is black, 1 is white. */
export type Light = number[]

/** A part of the window, as shares of its width and height. */
export type Region = { left: number; right: number; top: number; bottom: number }

/** The shade's own colour, and the cream the words are set in. */
const SHADE = [10, 14, 20]
const INK = [245, 237, 227]

const linear = (channel: number) => {
  const share = channel / 255
  return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
}

const luminance = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

/** The grey, 0 to 255, that has this luminance. */
const greyOf = (light: number) => {
  const share = light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055
  return Math.min(255, Math.max(0, share * 255))
}

/**
 * Reads a picture's pixels (RGBA, row by row) into the brightness of each part
 * of the window. The picture fills the window and is centred, as the page
 * shows it, so what falls outside the window's shape is left out. A part's
 * brightness is that of its brighter tenth: a patch of snow counts, a single
 * star does not.
 */
export function lightOf(pixels: ArrayLike<number>, width: number, height: number, windowShape: number): Light {
  const shape = width / height
  const seenWidth = shape > windowShape ? height * windowShape : width
  const seenHeight = shape > windowShape ? height : width / windowShape
  const x0 = (width - seenWidth) / 2
  const y0 = (height - seenHeight) / 2
  const light: Light = []
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const left = Math.floor(x0 + (seenWidth * col) / COLS)
      const right = Math.max(left + 1, Math.ceil(x0 + (seenWidth * (col + 1)) / COLS))
      const top = Math.floor(y0 + (seenHeight * row) / ROWS)
      const bottom = Math.max(top + 1, Math.ceil(y0 + (seenHeight * (row + 1)) / ROWS))
      const found: number[] = []
      for (let y = top; y < Math.min(bottom, height); y++) {
        for (let x = left; x < Math.min(right, width); x++) {
          const at = (y * width + x) * 4
          found.push(luminance(pixels[at], pixels[at + 1], pixels[at + 2]))
        }
      }
      found.sort((a, b) => a - b)
      light.push(found.length ? found[Math.min(found.length - 1, Math.floor(found.length * 0.9))] : 0)
    }
  }
  return light
}

/** The brightest part that a region touches. */
export function lightIn(light: Light, region: Region): number {
  let most = 0
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const touches = (col + 1) / COLS > region.left && col / COLS < region.right && (row + 1) / ROWS > region.top && row / ROWS < region.bottom
      if (touches) most = Math.max(most, light[row * COLS + col] ?? 0)
    }
  }
  return most
}

/** The contrast of cream words, at this strength, on a background this bright under this much shade. */
export function contrastOn(light: number, shade: number, ink: number): number {
  const grey = greyOf(light)
  const behind = SHADE.map((channel) => grey * (1 - shade) + channel * shade)
  const words = INK.map((channel, at) => channel * ink + behind[at] * (1 - ink))
  const a = luminance(words[0], words[1], words[2])
  const b = luminance(behind[0], behind[1], behind[2])
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/**
 * The least shade, 0 to 1, under which cream words at this strength reach the
 * target contrast (4.5 to 1 for text, 3 to 1 for large text) on a background
 * this bright.
 */
export function shadeFor(light: number, ink: number, target = 4.5): number {
  if (contrastOn(light, 0, ink) >= target) return 0
  let low = 0
  let high = 1
  for (let step = 0; step < 14; step++) {
    const middle = (low + high) / 2
    if (contrastOn(light, middle, ink) >= target) high = middle
    else low = middle
  }
  return high
}

/**
 * How much of a page's second shade to show, 0 to 1. `base` is the shade
 * already there for every photograph; `full` is the second shade at its
 * strongest. The two lie one over the other, so together they come to
 * 1 - (1 - base) × (1 - full × share).
 */
export function paleFor(light: number, layers: { base: number; full: number; ink: number; target?: number }): number {
  const needed = shadeFor(light, layers.ink, layers.target)
  if (needed <= layers.base) return 0
  const share = (1 - (1 - needed) / (1 - layers.base)) / layers.full
  return Math.min(1, Math.max(0, share))
}

/** A small copy of the picture to read: Unsplash will send one 64px wide. */
export function thumbOf(url: string): string {
  if (!url.startsWith("https://images.unsplash.com/")) return url
  const address = new URL(url)
  address.searchParams.set("w", "64")
  address.searchParams.set("q", "50")
  address.searchParams.delete("h")
  address.searchParams.delete("dpr")
  return address.toString()
}

/** A picture's pixels, read small. */
export type Reading = { pixels: Uint8ClampedArray; width: number; height: number }

/**
 * Reads a picture small. Resolves with nothing if the picture can't be read
 * (it failed to load, or the browser won't let its pixels be seen); the page
 * then falls back on the dominant colour.
 */
export function readPicture(url: string, across = 48): Promise<Reading | undefined> {
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.onerror = () => resolve(undefined)
    image.onload = () => {
      try {
        const width = across
        const height = Math.max(1, Math.round((across * image.naturalHeight) / Math.max(1, image.naturalWidth)))
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext("2d", { willReadFrequently: true })
        if (!context) return resolve(undefined)
        context.drawImage(image, 0, 0, width, height)
        resolve({ pixels: context.getImageData(0, 0, width, height).data, width, height })
      } catch {
        resolve(undefined)
      }
    }
    image.src = thumbOf(url)
  })
}
