/**
 * The `{t}` of the CMS check-time templates ('last check {t} ago', 'Online · checked {t} ago'):
 * how long ago a system was last checked, as a short duration ("1 min", "3 hr", "2 days").
 *
 * Formatted by Intl with a fixed locale, so the server render and the client refresh produce the
 * same text for the same clock (no hydration mismatch) and no unit word is hard-coded here.
 */

const LOCALE = 'en'
const formats = new Map<string, Intl.NumberFormat>()

function format(unit: 'minute' | 'hour' | 'day', value: number): string {
  let f = formats.get(unit)
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, { style: 'unit', unit, unitDisplay: 'short' })
    formats.set(unit, f)
  }
  return f.format(value)
}

/** "N min" up to an hour, then hours up to two days, then days; never less than 1 min. Null without a valid time. */
export function checkAge(lastCheckedAt: string | null | undefined, now: number): string | null {
  if (!lastCheckedAt) return null
  const at = Date.parse(lastCheckedAt)
  if (!Number.isFinite(at)) return null
  const minutes = Math.max(1, Math.round((now - at) / 60_000))
  if (minutes < 60) return format('minute', minutes)
  const hours = Math.round(minutes / 60)
  if (hours < 48) return format('hour', hours)
  return format('day', Math.round(hours / 24))
}

/** The most recent check among systems that are not coming soon (the legend's "last check"), or null */
export function latestCheck(systems: readonly { status: string | null; lastCheckedAt: string | null }[]): string | null {
  let best: string | null = null
  let bestAt = -Infinity
  for (const s of systems) {
    if (s.status === 'coming_soon' || !s.lastCheckedAt) continue
    const at = Date.parse(s.lastCheckedAt)
    if (Number.isFinite(at) && at > bestAt) {
      bestAt = at
      best = s.lastCheckedAt
    }
  }
  return best
}

/** Checks within this window of the newest one belong to the same health-check run */
export const BATCH_WINDOW_MS = 5 * 60_000
/** After this long without a check, the shown status is the last known one, not live */
export const STALE_AFTER_MS = 12 * 60 * 60_000

/**
 * One health-check run checks every system within seconds, so their ages would differ by a minute
 * at a boundary ("3 hr" on one card, "4 hr" on the next). A check within 5 minutes of the newest
 * one (`latest`) reads as the newest; any other check keeps its own time. Returns a normalised ISO
 * string (valid for <time dateTime>), or the input unchanged when it is not a valid time.
 */
export function batchTime(at: string, latest: string | null): string {
  const t = Date.parse(at)
  if (!Number.isFinite(t)) return at
  const l = latest ? Date.parse(latest) : NaN
  return new Date(Number.isFinite(l) && Math.abs(t - l) <= BATCH_WINDOW_MS ? l : t).toISOString()
}

/** Every system's check time snapped to its run (batchTime against the newest check) */
export function snapCheckTimes<T extends { status: string | null; lastCheckedAt: string | null }>(systems: readonly T[]): T[] {
  const latest = latestCheck(systems)
  return systems.map((s) => (s.lastCheckedAt ? { ...s, lastCheckedAt: batchTime(s.lastCheckedAt, latest) } : s))
}

/** True when the newest check is more than 12 hours before `now` (no check time: not stale) */
export function isStale(latestIso: string | null | undefined, now: number): boolean {
  if (!latestIso) return false
  const at = Date.parse(latestIso)
  return Number.isFinite(at) && now - at > STALE_AFTER_MS
}

/**
 * The clock a server render reads once and hands to its client islands (`renderedAt`), so their
 * first render shows the same check times as the HTML. Server Components render once per request.
 */
export function renderClock(): number {
  return Date.now()
}
