import { useEffect, useState } from "react"
import type { Weather } from "./day"
import { readForecast } from "./day"

/**
 * Weather from Open-Meteo: free, no key, and it allows requests from any
 * origin. The origin below must match the page's network.fetch grant in
 * src/index.ts, and a workspace owner has to allow it once in Notion.
 *
 * Nothing about the viewer is sent: only the fixed coordinates below.
 */
export const WEATHER_ORIGIN = "https://api.open-meteo.com"

/** South London, to two decimal places: near enough for the sky, vague enough to be nobody's address. */
export const PLACE = { name: "South London", latitude: 51.45, longitude: -0.1, timezone: "Europe/London" }

const CACHE_KEY = "daybreak-weather-v1"
const FRESH_FOR = 20 * 60 * 1000

function cached(): Weather | undefined {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return undefined
    const weather = JSON.parse(raw) as Weather
    // Yesterday's forecast is worse than none: its sunrise and "rest of the day" are stale.
    if (new Date(weather.fetchedAt).toDateString() !== new Date().toDateString()) return undefined
    return weather
  } catch {
    return undefined
  }
}

async function fetchWeather(): Promise<Weather | undefined> {
  const url =
    `${WEATHER_ORIGIN}/v1/forecast?latitude=${PLACE.latitude}&longitude=${PLACE.longitude}` +
    "&current=temperature_2m,apparent_temperature,weather_code,is_day" +
    "&hourly=precipitation_probability" +
    "&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset" +
    `&timezone=${encodeURIComponent(PLACE.timezone)}&forecast_days=1`
  const response = await fetch(url)
  if (!response.ok) return undefined
  return readForecast(await response.json(), new Date())
}

/**
 * The current weather, refreshed every twenty minutes while the page is open.
 * If the request is blocked (the origin isn't allowed yet) or fails, the page
 * simply has no weather: it never shows an error for something this ambient.
 */
export function useWeather(): Weather | undefined {
  const [weather, setWeather] = useState<Weather | undefined>(cached)

  useEffect(() => {
    let alive = true
    async function refresh() {
      const last = cached()
      if (last && Date.now() - last.fetchedAt < FRESH_FOR) {
        setWeather(last)
        return
      }
      try {
        const next = await fetchWeather()
        if (!alive || !next) return
        setWeather(next)
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(next))
        } catch {
          // Storage can be unavailable in a sandbox; the weather still shows.
        }
      } catch {
        // Offline, blocked or rate limited: keep whatever we had.
      }
    }
    void refresh()
    const timer = setInterval(refresh, FRESH_FOR)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  return weather
}
