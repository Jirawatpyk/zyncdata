/**
 * Status words for the landing (comp `WORD`, `statusText`, `statusAria`), shared by the server
 * sections and the arc island. Every state has its own words, never colour alone.
 */
import type { SystemsContent } from '@/lib/validations/content'
import { fillTemplate } from '@/lib/content/fill-template'
import { checkAge } from './check-age'

export type StatusCopy = SystemsContent['status']
/** online | offline | coming_soon | null (status unknown) */
export type ShownStatus = 'online' | 'offline' | 'coming_soon' | null

/** The status word: Online, Offline, Coming soon, Status unknown */
export function statusWord(status: ShownStatus, copy: StatusCopy): string {
  if (status === 'online') return copy.online
  if (status === 'offline') return copy.offline
  if (status === 'coming_soon') return copy.soon
  return copy.unknown
}

/** Visible status line: 'Online · checked 2 min ago' when there is a check time, else the word */
export function statusText(
  system: { status: ShownStatus; lastCheckedAt: string | null },
  copy: StatusCopy,
  now: number,
): string {
  const t = system.status === 'online' || system.status === 'offline' ? checkAge(system.lastCheckedAt, now) : null
  if (t && system.status === 'online') return fillTemplate(copy.checked, { t })
  if (t && system.status === 'offline') return fillTemplate(copy.offChecked, { t })
  return statusWord(system.status, copy)
}

/** The status line as spoken in an accessible name ('Online, checked 2 min ago') */
export function statusAria(text: string): string {
  return text.replace(' · ', ', ')
}
