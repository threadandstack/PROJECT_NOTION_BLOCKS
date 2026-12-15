import { useEffect, useState } from "react"
import type { Sun } from "./photos"
import { readSun } from "./photos"

/**
 * Today's sunrise and sunset, from Open-Meteo: free, no key. Daybreak asks the
 * same service about the same place, so both pages agree on the part of the
 * day. Nothing about the reader is sent: only the fixed coordinates below.
 *
 * The origin must match this page's network.fetch grant in src/index.ts.
 */
const PLACE = { latitude: 51.45, longitude: -0.1, timezone: "Europe/London" }
const SUN_URL =
  `https://api.open-meteo.com/v1/forecast?latitude=${PLACE.latitude}&longitude=${PLACE.longitude}` +
  `&daily=sunrise,sunset&timezone=${encodeURIComponent(PLACE.timezone)}&forecast_days=1`

const CACHE_KEY = "lightsmith:sun"

function cached(): Sun | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null") as { day?: string; sun?: Sun } | null
    return saved && saved.day === new Date().toDateString() ? saved.sun : undefined
  } catch {
    return undefined
  }
}

/** Until it arrives, or if the request is blocked, the page uses the same middling day Daybreak does. */
export function useSun(): Sun | undefined {
  const [sun, setSun] = useState<Sun | undefined>(cached)
  const today = new Date().toDateString()
  useEffect(() => {
    if (cached()) return
    let alive = true
    fetch(SUN_URL)
      .then((response) => (response.ok ? response.json() : undefined))
      .then((body) => {
        const next = readSun(body)
        if (!alive || !next) return
        setSun(next)
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ day: new Date().toDateString(), sun: next }))
        } catch {
          // Nowhere to keep it; it is asked for again next time.
        }
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [today])
  return sun
}
