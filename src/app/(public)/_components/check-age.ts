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

/**
 * The clock a server render reads once and hands to its client islands (`renderedAt`), so their
 * first render shows the same check times as the HTML. Server Components render once per request.
 */
export function renderClock(): number {
  return Date.now()
}
