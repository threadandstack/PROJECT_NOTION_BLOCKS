/**
 * The photographs behind the page, one pair for each part of the day. They're
 * bundled because the sandbox blocks images from other sites. All are from
 * Unsplash, by way of the Lorem Picsum catalogue, and free to use; the
 * photographer is credited at the foot of the page.
 *
 * `tone` is the photograph's dominant colour, shown while it loads.
 */
export type Band = "dawn" | "morning" | "afternoon" | "evening" | "night"

export type Photo = { id: number; author: string; tone: string; load: () => Promise<{ default: string }> }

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
