/**
 * The photographs behind the page, one pair for each part of the day. They're
 * bundled because the sandbox blocks images from other sites. All are from
 * Unsplash, by way of the Lorem Picsum catalogue, and free to use; the
 * photographer is credited at the foot of the page.
 *
 * `tone` is the photograph's dominant colour, shown while it loads.
 */
export type Band = "dawn" | "morning" | "afternoon" | "evening" | "night"

export type Photo = {
  id: number
  author: string
  tone: string
  load: () => Promise<{ default: string }>
  /** Set on photographs from the Unsplash pool: what it shows, and the photographer's profile. */
  place?: string
  profile?: string
}

export const PHOTOS: Record<Band, Photo[]> = {
  dawn: [
    { id: 213, author: "Kelly Sikkema", tone: "#7d7573", load: () => import("./photos/213.webp") },
    { id: 385, author: "Griffin Keller", tone: "#707579", load: () => import("./photos/385.webp") },
  ],
  morning: [
    { id: 11, author: "Paul Jarvis", tone: "#58695f", load: () => import("./photos/11.webp") },
    { id: 235, author: "Paul E. Harrer", tone: "#4e5a5c", load: () => import("./photos/235.webp") },
  ],
  afternoon: [
    { id: 10, author: "Paul Jarvis", tone: "#395154", load: () => import("./photos/10.webp") },
    { id: 381, author: "Nick West", tone: "#455455", load: () => import("./photos/381.webp") },
  ],
  evening: [
    { id: 251, author: "Tiago Gerken", tone: "#535047", load: () => import("./photos/251.webp") },
    { id: 362, author: "Ry Van", tone: "#554735", load: () => import("./photos/362.webp") },
  ],
  night: [
    { id: 377, author: "Martin Staněk", tone: "#262d34", load: () => import("./photos/377.webp") },
    { id: 296, author: "Greg Shield", tone: "#1e3d4e", load: () => import("./photos/296.webp") },
  ],
}

/**
 * The part of the day by the clock. This page asks for no weather, so it has
 * no sunrise to follow: the hours are a middling day's.
 */
export function bandAt(hour: number): Band {
  if (hour < 5) return "night"
  if (hour < 8) return "dawn"
  if (hour < 12) return "morning"
  if (hour < 17) return "afternoon"
  if (hour < 21) return "evening"
  return "night"
}

export function dayOfYear(date: Date): number {
  return Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86400000)
}

/** One photograph per part of the day, changing each day. */
export function photoFor(band: Band, day: number): Photo {
  const set = PHOTOS[band]
  return set[day % set.length]
}

// ── The Unsplash pool, shared with Daybreak ─────────────────────────────────

/** The names the photo database gives the parts of the day. */
export const BAND_NAMES: Record<Band, string> = { dawn: "Dawn", morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "Night" }

/** Unsplash's home, with the referral its terms ask for. */
export const UNSPLASH_HOME = "https://unsplash.com/?utm_source=daybreak&utm_medium=referral"

/** A darkened version of the photograph's dominant colour, shown while it loads. */
export function toneFor(colour: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(colour.trim())
  if (!match) return "#1c2533"
  const [r, g, b] = [0, 2, 4].map((at) => Math.round(parseInt(match[1].slice(at, at + 2), 16) * 0.42))
  return `rgb(${r} ${g} ${b})`
}

/** Unsplash's raw image link, asked for at a size that suits a full window. Must match Daybreak's, so both load one file. */
export function sized(raw: string): string {
  return `${raw}${raw.includes("?") ? "&" : "?"}w=2400&q=72&auto=format&fit=max`
}

type PoolValues = Record<string, unknown>

/**
 * A row of the photo database as a photograph, or nothing if the row can't be
 * shown. The id is worked out exactly as Daybreak works it out, so both pages
 * put the pool in the same order.
 */
export function poolPhoto(id: string, values: PoolValues): Photo | undefined {
  const image = typeof values.image === "string" ? values.image : ""
  const author = typeof values.author === "string" ? values.author : ""
  if (values.hide === true || !author || !image.startsWith("https://images.unsplash.com/")) return undefined
  const url = sized(image)
  return {
    id: 100000 + [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 1_000_000_007, 7),
    author,
    place: typeof values.title === "string" && values.title ? values.title : "Untitled photograph",
    tone: toneFor(typeof values.colour === "string" ? values.colour : ""),
    load: () => Promise.resolve({ default: url }),
    profile: typeof values.profile === "string" ? values.profile : "",
  }
}
