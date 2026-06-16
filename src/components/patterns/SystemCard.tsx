import Image from 'next/image'
import { cn } from '@/lib/utils'
import StatusBadge from '@/components/patterns/StatusBadge'
import RelativeTime from '@/components/patterns/RelativeTime'

interface SystemCardProps {
  name: string
  url: string
  logoUrl: string | null
  description: string | null
  status: string | null
  lastCheckedAt: string | null
  /**
   * When false, the card is display-only: visible but NOT clickable.
   * The real system URL is intentionally NOT rendered into the HTML for
   * logged-out visitors so it cannot be copied from the page source.
   */
  isAuthenticated: boolean
}

const CARD_BASE_CLASSES =
  'group relative block h-full overflow-hidden rounded-xl border border-gray-200/80 bg-white p-6 shadow-sm'

export default function SystemCard({
  name,
  url,
  logoUrl,
  description,
  status,
  lastCheckedAt,
  isAuthenticated,
}: SystemCardProps) {
  const isComingSoon = status === 'coming_soon'

  const logo = logoUrl ? (
    <Image
      src={logoUrl}
      alt={`${name} logo`}
      width={64}
      height={64}
      className="h-16 w-16 rounded-xl object-contain"
    />
  ) : (
    <div
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-dxt-primary/15 to-dxt-secondary/15 text-2xl font-bold text-dxt-primary"
      aria-hidden="true"
    >
      {name.charAt(0)}
    </div>
  )

  const details = (
    <div className="min-w-0 flex-1">
      <h3 className="text-xl font-semibold text-gray-800">{name}</h3>
      {description && (
        <p className="mt-1.5 text-sm leading-relaxed text-gray-500">
          {description}
        </p>
      )}
      <div className="mt-2 flex flex-col gap-1">
        <StatusBadge status={status} />
        {!isComingSoon && <RelativeTime lastCheckedAt={lastCheckedAt} />}
      </div>
    </div>
  )

  // Logged-out: display-only card. No anchor, no href, no real URL in the DOM.
  if (!isAuthenticated) {
    return (
      <div className={cn(CARD_BASE_CLASSES, 'cursor-default')}>
        <span className="sr-only">{`Login required to access ${name}`}</span>
        <div className="flex items-start gap-4">
          {logo}
          {details}
          {/* Lock indicator — communicates "login required" */}
          <svg
            className="mt-1 h-5 w-5 shrink-0 text-gray-300"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
            />
          </svg>
        </div>
      </div>
    )
  }

  // Logged-in: original clickable behavior.
  const href = isComingSoon ? `/coming-soon?system=${encodeURIComponent(name)}` : url
  const target = isComingSoon ? undefined : '_blank'
  const rel = isComingSoon ? undefined : 'noopener noreferrer'

  return (
    <a
      className={cn(
        CARD_BASE_CLASSES,
        'motion-safe:transition-all motion-safe:duration-300 motion-safe:ease-out',
        'motion-safe:hover:-translate-y-1.5 motion-safe:hover:shadow-xl motion-safe:hover:shadow-dxt-primary/10 motion-safe:hover:border-dxt-primary/30',
        'focus-visible:ring-2 focus-visible:ring-dxt-primary focus-visible:outline-none',
      )}
      href={href}
      target={target}
      rel={rel}
      aria-label={`${isComingSoon ? `${name} - Coming Soon` : `Visit ${name}`}${description ? ` - ${description}` : ''}`}
    >
      {/* Top accent bar */}
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-dxt-primary via-dxt-accent to-dxt-secondary opacity-0 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:group-hover:opacity-100" />

      <div className="flex items-start gap-4">
        {logo}
        {details}
        {/* Arrow indicator */}
        <svg
          className="mt-1 h-5 w-5 shrink-0 text-gray-300 motion-safe:transition-all motion-safe:duration-300 motion-safe:group-hover:translate-x-1 motion-safe:group-hover:text-dxt-primary"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2}
          stroke="currentColor"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12h15m0 0l-6.75-6.75M19.5 12l-6.75 6.75" />
        </svg>
      </div>
    </a>
  )
}
