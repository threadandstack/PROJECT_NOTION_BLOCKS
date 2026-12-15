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
  /** Set on pool photographs: how pale it is, 0 to 1. Bundled ones are judged from `tone`. */
  pale?: number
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

/** Minutes since midnight for sunrise and sunset. */
export type Sun = { sunrise: number; sunset: number }

/** Roughly London at the equinox; used until the day's real sunrise and sunset arrive. Daybreak's own. */
export const DEFAULT_SUN: Sun = { sunrise: 6 * 60 + 30, sunset: 18 * 60 + 30 }

export function minutesOf(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

/**
 * The part of the day, following the sun rather than the clock. Word for word
 * Daybreak's rule, so both pages change photograph at the same minute.
 */
export function bandAt(minutes: number, sun: Sun = DEFAULT_SUN): Band {
  const { sunrise, sunset } = sun
  if (minutes < sunrise - 45) return "night"
  if (minutes < sunrise + 30) return "dawn"
  if (minutes < Math.min(12 * 60, sunset - 60)) return "morning"
  if (minutes < sunset - 60) return "afternoon"
  if (minutes < sunset + 90) return "evening"
  return "night"
}

/** Sunrise and sunset out of Open-Meteo's answer, or nothing if it isn't one. */
export function readSun(body: unknown): Sun | undefined {
  const daily = (body as { daily?: { sunrise?: string[]; sunset?: string[] } } | null)?.daily
  const minutes = (time: string | undefined) => {
    const match = /T(\d{2}):(\d{2})/.exec(time ?? "")
    return match ? Number(match[1]) * 60 + Number(match[2]) : undefined
  }
  const sunrise = minutes(daily?.sunrise?.[0])
  const sunset = minutes(daily?.sunset?.[0])
  return sunrise === undefined || sunset === undefined ? undefined : { sunrise, sunset }
}

export function dayOfYear(date: Date): number {
  // Counted from midnight to midnight, as Daybreak counts it, so a change of clocks never moves the day.
  const start = new Date(date.getFullYear(), 0, 0)
  return Math.round((new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() - start.getTime()) / 86400000)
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

/** A darkened version of the photograph's dominant colour, shown while it loads. */
export function toneFor(colour: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(colour.trim())
  if (!match) return "#1c2533"
  const [r, g, b] = [0, 2, 4].map((at) => Math.round(parseInt(match[1].slice(at, at + 2), 16) * 0.42))
  return `rgb(${r} ${g} ${b})`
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

/** Unsplash's raw image link, asked for at a size that suits a full window. Must match Daybreak's, so both load one file. */
export function sized(raw: string, width = photoWidth()): string {
  return `${raw}${raw.includes("?") ? "&" : "?"}w=${width}&q=72&auto=format&fit=max`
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
    pale: paleOf(typeof values.colour === "string" ? values.colour : ""),
    load: () => Promise.resolve({ default: url }),
    profile: typeof values.profile === "string" ? values.profile : "",
  }
}
