import CheckAge from './CheckAge'
import { checkAge } from './check-age'
import { statusText, type ShownStatus, type StatusCopy } from './system-status'

export interface StatusLineProps {
  system: { status: ShownStatus; lastCheckedAt: string | null }
  copy: StatusCopy
  /** The server's clock (ms); the check time refreshes on the client from it */
  renderedAt: number
}

/**
 * A system's visible status line ('Online · checked 2 min ago', 'Coming soon', ...). With a check
 * time it renders through CheckAge, so the time stays true after load without a hydration
 * mismatch. Server Component (shared by the hero's "Your systems" pills and the system cards).
 */
export default function StatusLine({ system, copy, renderedAt }: StatusLineProps) {
  const { status, lastCheckedAt } = system
  if (lastCheckedAt && (status === 'online' || status === 'offline') && checkAge(lastCheckedAt, renderedAt)) {
    return (
      <CheckAge
        template={status === 'online' ? copy.checked : copy.offChecked}
        at={lastCheckedAt}
        renderedAt={renderedAt}
      />
    )
  }
  return <>{statusText(system, copy, renderedAt)}</>
}
