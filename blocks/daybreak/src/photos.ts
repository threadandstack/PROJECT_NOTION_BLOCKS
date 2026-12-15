import type { Band } from "./day"

/**
 * The photographs. They're bundled with the page because the sandbox blocks
 * images from other sites. All are from Unsplash, by way of the Lorem Picsum
 * catalogue, and free to use; each is credited on the page.
 *
 * `load` is a dynamic import, so the page only downloads the one it shows.
 * `tone` is the photo's dominant colour, shown while it loads. `ink` is the
 * colour the logo takes over this photo: a tint of the hue that carries the
 * most colour across the whole photograph, or the brand's off-white when the
 * photograph is close to grey. It is light on most photos and dark on the
 * palest, whichever reads better against the corner it sits in.
 */
export type Photo = {
  id: number
  author: string
  place: string
  tone: string
  ink: string
  load: () => Promise<{ default: string }>
  /** Set on photographs from the Unsplash pool: the photographer's profile, linked from the credit. */
  profile?: string
  /** Set on pool photographs: how pale it is, 0 to 1. Bundled ones are judged from `tone`. */
  pale?: number
}

const photo = (id: number, author: string, place: string, tone: string, ink: string, load: Photo["load"]): Photo => ({
  id,
  author,
  place,
  tone,
  ink,
  load,
})

export const PHOTOS: Record<Band, Photo[]> = {
  dawn: [
    photo(213, "Kelly Sikkema", "Mist over the water", "#7d7573", "#ecded5", () => import("./photos/213.webp")),
    photo(385, "Griffin Keller", "A still sea at first light", "#707579", "#d7e1ea", () => import("./photos/385.webp")),
    photo(313, "Sonja Langford", "Low mist before sunrise", "#555252", "#f5ede3", () => import("./photos/313.webp")),
    photo(110, "Kenneth Thewissen", "First light on the fields", "#5f4a25", "#f3e5ce", () => import("./photos/110.webp")),
  ],
  morning: [
    photo(11, "Paul Jarvis", "A river valley under low cloud", "#58695f", "#d7eae2", () => import("./photos/11.webp")),
    photo(235, "Paul E. Harrer", "Still water below the mountain", "#4e5a5c", "#d7e6ea", () => import("./photos/235.webp")),
    photo(353, "Forrest Cavale", "Cloud resting on the forest", "#303e3c", "#d7e8ea", () => import("./photos/353.webp")),
    photo(406, "Roland Batke-Mutschler", "The mountain coming out of the cloud", "#636668", "#f5ede3", () => import("./photos/406.webp")),
  ],
  afternoon: [
    photo(10, "Paul Jarvis", "Forest running down to the sea", "#395154", "#d3ebee", () => import("./photos/10.webp")),
    photo(16, "Paul Jarvis", "A quiet stretch of coast", "#4e676e", "#d1e8f0", () => import("./photos/16.webp")),
    photo(381, "Nick West", "Deep water between the headlands", "#455455", "#d7e4ea", () => import("./photos/381.webp")),
    photo(347, "Alex Talmon", "Dune grass and a pale sea", "#8c887e", "#2e2719", () => import("./photos/347.webp")),
    photo(287, "Aleksandra Boguslawska", "Green hills in the wind", "#6c775a", "#f1f3ce", () => import("./photos/287.webp")),
    photo(128, "Matteo Minelli", "Reeds at the lake's edge", "#3f4337", "#e8ead7", () => import("./photos/128.webp")),
  ],
  evening: [
    photo(251, "Tiago Gerken", "Late light over the hills", "#535047", "#eae4d7", () => import("./photos/251.webp")),
    photo(362, "Ry Van", "The tide going out at sunset", "#554735", "#efe3d2", () => import("./photos/362.webp")),
    photo(277, "Taylor Leopold", "A track through the wheat", "#494742", "#ebe3d6", () => import("./photos/277.webp")),
    photo(386, "Topich", "Rocks above a sea of cloud", "#5f5e5b", "#f5ede3", () => import("./photos/386.webp")),
    photo(184, "Tim de Groot", "Dunes after sunset", "#311917", "#eedbd2", () => import("./photos/184.webp")),
  ],
  night: [
    photo(377, "Martin Staněk", "Snow on the ridge at dusk", "#262d34", "#d7dfea", () => import("./photos/377.webp")),
    photo(384, "Griffin Keller", "Dark water, barely moving", "#354f5e", "#cee4f2", () => import("./photos/384.webp")),
    photo(412, "Samuel Rohl", "Pines around a still lake", "#4c464a", "#f5ede3", () => import("./photos/412.webp")),
    photo(296, "Greg Shield", "The range under a deep blue sky", "#1e3d4e", "#cee5f3", () => import("./photos/296.webp")),
  ],
}

/** One photograph per part of the day, changing each day and never repeating two days running. */
export function photoFor(band: Band, dayOfYear: number): Photo {
  const set = PHOTOS[band]
  return set[dayOfYear % set.length]
}

// ── The Unsplash pool ──────────────────────────────────────────────────────
//
// Most photographs come from the "Daybreak photos" database, which a worker
// tops up from Unsplash every day. The bundled set above is what the page
// falls back on when that database or an image can't be reached.

export const UNSPLASH_HOME = "https://unsplash.com/?utm_source=daybreak&utm_medium=referral"
const BRAND_INK = "#f5ede3"

function hsl(hex: string): { h: number; s: number; l: number } | undefined {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return undefined
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(match[1].slice(at, at + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l }
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6
  return { h, s, l }
}

/**
 * The logo's colour over a pool photograph, from the dominant colour Unsplash
 * gives for it: a light tint of that hue, or the brand's off-white when the
 * colour is close to grey.
 */
export function inkFor(colour: string): string {
  const base = hsl(colour)
  if (!base || base.s < 0.14) return BRAND_INK
  const saturation = Math.min(0.6, Math.max(0.3, base.s * 0.8))
  return `hsl(${Math.round(base.h * 360)} ${Math.round(saturation * 100)}% 88%)`
}

/**
 * How pale a photograph is, from its dominant colour: 0 for a dark one, 1 for a
 * pale one. The page darkens a pale photograph more behind its words, and
 * leaves a dark one alone. An unknown colour counts as middling.
 */
export function paleOf(colour: string): number {
  const match = /^#?([0-9a-f]{6})$/i.exec(colour.trim())
  if (!match) return 0.4
  const [r, g, b] = [0, 2, 4].map((at) => {
    const channel = parseInt(match[1].slice(at, at + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return Math.min(1, Math.max(0, (luminance - 0.08) / 0.22))
}

/** A darkened version of the dominant colour, shown while the photograph loads. */
export function toneFor(colour: string): string {
  const base = hsl(colour)
  if (!base) return "#1c2533"
  return `hsl(${Math.round(base.h * 360)} ${Math.round(Math.min(base.s, 0.5) * 100)}% ${Math.round(Math.min(base.l, 0.4) * 70)}%)`
}

/**
 * How wide to ask for the photograph. 2400 suits most windows. A wider window
 * (an ultra-wide screen is 5120 across) asks for more, in steps so nearby
 * widths share one file, or the picture is stretched soft. Daybreak, Lightsmith
 * and the writing page use the same sum, so all three load one file.
 */
export function photoWidth(): number {
  if (typeof window === "undefined") return 2400
  return Math.min(5120, Math.max(2400, Math.ceil(window.innerWidth / 640) * 640))
}

/** Unsplash's raw image link, asked for at a size that suits a full window. */
export function sized(raw: string, width = photoWidth()): string {
  return `${raw}${raw.includes("?") ? "&" : "?"}w=${width}&q=72&auto=format&fit=max`
}

type PoolValues = Record<string, string | boolean | null | undefined>

/** A row of the photo database as a photograph, or nothing if the row can't be shown. */
export function poolPhoto(id: string, values: PoolValues): Photo | undefined {
  const image = typeof values.image === "string" ? values.image : ""
  const author = typeof values.author === "string" ? values.author : ""
  if (values.hide === true || !author || !image.startsWith("https://images.unsplash.com/")) return undefined
  const colour = typeof values.colour === "string" ? values.colour : ""
  const url = sized(image)
  return {
    // Bundled photographs have small whole-number ids; pool ones are hashed well clear of them.
    id: 100000 + [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 1_000_000_007, 7),
    author,
    place: typeof values.title === "string" && values.title ? values.title : "Untitled photograph",
    tone: toneFor(colour),
    ink: inkFor(colour),
    pale: paleOf(colour),
    load: () => Promise.resolve({ default: url }),
    profile: typeof values.profile === "string" ? values.profile : "",
  }
}
