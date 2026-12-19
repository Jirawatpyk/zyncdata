'use client'

import { useEffect, useState } from 'react'
import { fillTemplate } from '@/lib/content/fill-template'
import { checkAge } from './check-age'

export interface CheckAgeProps {
  /** CMS template with {t}, e.g. 'last check {t} ago' */
  template: string
  /** ISO time of the check */
  at: string
  /** The server's clock when it rendered (ms): the first client render matches it exactly */
  renderedAt: number
}

/**
 * A check time that stays true: renders the server's text first (no hydration mismatch), then
 * refreshes from the visitor's clock after mount and every minute.
 */
export default function CheckAge({ template, at, renderedAt }: CheckAgeProps) {
  const [now, setNow] = useState(renderedAt)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [])
  const t = checkAge(at, now)
  return <>{t ? fillTemplate(template, { t }) : ''}</>
}
