import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { initialOf } from './system-tile'

export interface LogoFrameProps {
  /** The system's name: the monogram's letter (never shown as text to screen readers) */
  name: string
  /** The system's logo URL, or null for a monogram */
  logo: string | null
  /** 'dark' on charcoal surfaces (the hero hub): a faint white edge, the monogram on #26323a */
  surface?: 'light' | 'dark'
  /** Frame size in px (else `--lf` from the parent, default 48) */
  size?: number
  className?: string
}

/**
 * One frame for every system logo (cards, "Your systems" pills, hub nodes): a white rounded
 * square of `--lf` (default 48px) with a 1px edge and a padded, contained logo, so tiny and
 * oversized logos read at the same weight. A system without a logo gets a monogram in the same
 * geometry: its initial in the accent on the charcoal.
 *
 * The logo is the plate itself (`img[data-logo]`) and the monogram is its next sibling, hidden by
 * CSS while the logo shows. LogoFallback hides a logo that fails to load, and the monogram shows
 * in its place. Decorative: the name is always next to it, or in the node's accessible name.
 * Server Component.
 */
export default function LogoFrame({ name, logo, surface = 'light', size, className }: LogoFrameProps) {
  const style = size ? ({ '--lf': `${size}px` } as CSSProperties) : undefined
  return (
    <span aria-hidden="true" className={cn('lf', surface === 'dark' && 'lf-dk', className)} style={style}>
      {logo && (
        // A plain img: LogoFallback swaps a logo that fails to load for the monogram
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" data-logo="" className="lf-img" />
      )}
      <span className="lf-mono">{initialOf(name)}</span>
    </span>
  )
}
