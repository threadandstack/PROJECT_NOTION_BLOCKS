/**
 * What the Daybreak photo sync asks Unsplash for, and what it keeps. Kept free
 * of the Workers SDK so it can be tested; src/index.ts does the fetching and
 * the writing.
 *
 * Unsplash's API terms shape this:
 *  - the row stores the image link the API returns, never a copy (hotlinking);
 *  - a photo is only added after Unsplash has been told it is being used;
 *  - the row keeps the photographer's name and profile for the credit.
 */

export const BANDS = ["Dawn", "Morning", "Afternoon", "Evening", "Night"] as const
export type BandName = (typeof BANDS)[number]

/** Search phrases per part of the day. One is used each day, in turn. */
export const SEARCHES: Record<BandName, string[]> = {
  Dawn: ["misty sunrise landscape", "dawn fog over lake", "first light mountains mist", "sunrise forest fog"],
  Morning: ["bright morning hills", "green valley morning", "calm mountain lake", "sunlit meadow morning"],
  Afternoon: ["wild coastline nature", "rolling green hills", "alpine meadow mountains", "river valley landscape"],
  Evening: ["sunset landscape nature", "golden hour fields", "dusk over mountains", "evening light on the sea"],
  Night: ["night sky stars mountains", "milky way landscape", "moonlit landscape", "blue hour mountains lake"],
}

/** New photographs asked for per part of the day, each run. */
export const PER_BAND = 6
/** How many photo IDs the sync remembers, so it never adds (or re-reports) one twice. */
export const SEEN_LIMIT = 6000
/** Used in the links back to Unsplash, as its guidelines ask. */
export const UTM = "utm_source=daybreak&utm_medium=referral"

export type Search = { band: BandName; query: string; page: number }

/**
 * The searches for the sync's nth run. The phrase changes every run, and each
 * time a phrase comes round again it asks for the next page, so the first runs
 * get Unsplash's best matches and later ones work down the list. The part of
 * the day that goes first also rotates, so if Unsplash's hourly limit cuts a
 * run short it isn't always the same one that misses out.
 */
export function searchesFor(run: number): Search[] {
  const searches = BANDS.map((band) => {
    const phrases = SEARCHES[band]
    return { band, query: phrases[run % phrases.length], page: 1 + (Math.floor(run / phrases.length) % 30) }
  })
  const first = (run + BANDS.length - 1) % BANDS.length
  return [...searches.slice(first), ...searches.slice(0, first)]
}

export function searchUrl(search: Search): string {
  const params = new URLSearchParams({
    query: search.query,
    page: String(search.page),
    per_page: String(PER_BAND * 3),
    orientation: "landscape",
    content_filter: "high",
  })
  return `https://api.unsplash.com/search/photos?${params}`
}

/** The parts of Unsplash's photo object the sync reads. */
export type UnsplashPhoto = {
  id?: string
  width?: number
  height?: number
  color?: string | null
  description?: string | null
  alt_description?: string | null
  premium?: boolean
  plus?: boolean
  sponsorship?: unknown
  urls?: { raw?: string; regular?: string }
  user?: { name?: string; links?: { html?: string } }
}

export type PhotoRow = {
  id: string
  name: string
  image: string
  preview: string
  photographer: string
  profile: string
  band: BandName
  colour: string
}

/** Words in a photo's description that mean it isn't a quiet landscape. */
const NOT_LANDSCAPE =
  /\b(people|person|man|men|woman|women|girl|boy|couple|child|children|family|crowd|tourists?|city|cityscape|skyline|buildings?|street|cars?|grayscale|black and white|text|sign)\b/i

/**
 * Free, full-size, wide photographs of landscape only: paid ones carry a
 * watermark, small ones blur on a big screen, and people or streets break the calm.
 */
export function usable(photo: UnsplashPhoto): boolean {
  if (NOT_LANDSCAPE.test(`${photo.alt_description ?? ""} ${photo.description ?? ""}`)) return false
  if (!photo.id || !photo.urls?.raw || !photo.user?.name || !photo.user.links?.html) return false
  if (photo.premium || photo.plus || photo.sponsorship) return false
  if (!photo.urls.raw.startsWith("https://images.unsplash.com/")) return false
  const width = photo.width ?? 0
  const height = photo.height ?? 0
  return width >= 3000 && height > 0 && width / height >= 1.3
}

const sentence = (text: string) => {
  const trimmed = text.trim().replace(/\s+/g, " ")
  const short = trimmed.length > 70 ? `${trimmed.slice(0, 67).trimEnd()}…` : trimmed
  return short.charAt(0).toUpperCase() + short.slice(1)
}

export function toRow(photo: UnsplashPhoto, band: BandName): PhotoRow {
  const profile = photo.user?.links?.html ?? ""
  return {
    id: photo.id ?? "",
    name: sentence(photo.alt_description || photo.description || "Untitled photograph"),
    image: photo.urls?.raw ?? "",
    preview: photo.urls?.regular ?? photo.urls?.raw ?? "",
    photographer: photo.user?.name ?? "",
    profile: profile ? `${profile}?${UTM}` : "",
    band,
    colour: typeof photo.color === "string" ? photo.color : "",
  }
}

/**
 * The darkest a photograph may be for each part of the day, by the lightness
 * of its dominant colour (0 black, 1 white). The pages apply the same rule to
 * the rows already in the database (`DARKEST` in each page's pool.ts; a test
 * holds the two alike), so this only saves adding rows that would never show.
 */
export const DARKEST: Record<BandName, number> = { Dawn: 0.12, Morning: 0.28, Afternoon: 0.28, Evening: 0.12, Night: 0 }

/** Whether a photograph is light enough for its part of the day. One with no colour is let through. */
export function lightEnough(photo: UnsplashPhoto, band: BandName): boolean {
  const match = /^#?([0-9a-f]{6})$/i.exec((photo.color ?? "").trim())
  if (!match) return true
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(match[1].slice(at, at + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b >= DARKEST[band]
}

/** The first few usable photographs the sync hasn't had before. */
export function pickNew(photos: UnsplashPhoto[], band: BandName, seen: ReadonlySet<string>): PhotoRow[] {
  const rows: PhotoRow[] = []
  for (const photo of photos) {
    if (rows.length >= PER_BAND) break
    if (!usable(photo) || !lightEnough(photo, band) || seen.has(photo.id ?? "") || rows.some((row) => row.id === photo.id)) continue
    rows.push(toRow(photo, band))
  }
  return rows
}
