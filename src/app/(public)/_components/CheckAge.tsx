'use client'

import { useEffect, useState } from 'react'
import { fillTemplate } from '@/lib/content/fill-template'
import { checkAge, isStale } from './check-age'

export interface CheckAgeProps {
  /** CMS template with {t}, e.g. 'last check {t} ago' */
  template: string
  /**
   * CMS template with {t} shown instead once the check is more than 12 hours old (the status is
   * the last known one), e.g. 'Last known status, checked {t} ago'. Without it the text never swaps.
   */
  staleTemplate?: string
  /** ISO time of the check */
  at: string
  /** The server's clock when it rendered (ms): the first client render matches it exactly */
  renderedAt: number
}

/** The check's ISO time for <time dateTime>, or undefined when it is not a valid time */
function isoOf(at: string): string | undefined {
  const t = Date.parse(at)
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined
}

/**
 * A check time that stays true: renders the server's text first (no hydration mismatch), then
 * refreshes from the visitor's clock after mount and every minute. A <time> element carries the
 * machine-readable check time; its absolute-time tooltip (`title`, the visitor's own time zone and
 * locale) is set only after mount, so the server HTML never depends on a time zone. Past 12 hours
 * it swaps to `staleTemplate`, decided from the same clock as the text.
 */
export default function CheckAge({ template, staleTemplate, at, renderedAt }: CheckAgeProps) {
  const [now, setNow] = useState(renderedAt)
  const [title, setTitle] = useState<string | undefined>(undefined)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(() => {
      tick()
      const t = Date.parse(at)
      if (Number.isFinite(t)) setTitle(new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(t))
    }, 0)
    const timer = setInterval(tick, 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [at])
  const t = checkAge(at, now)
  if (!t) return null
  const text = fillTemplate(staleTemplate && isStale(at, now) ? staleTemplate : template, { t })
  return (
    <time dateTime={isoOf(at)} title={title}>
      {text}
    </time>
  )
}
