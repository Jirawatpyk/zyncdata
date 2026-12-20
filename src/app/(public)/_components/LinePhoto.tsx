import { getImageProps } from 'next/image'
import { cn } from '@/lib/utils'

/** The business-line photos (graded at export, public/landing/CREDITS.md) */
export const LINE_PHOTOS = {
  platform: '/landing/line-platform.jpg',
  solutions: '/landing/line-solutions.jpg',
  data: '/landing/line-data.jpg',
} as const
export type LinePhotoKey = keyof typeof LINE_PHOTOS

/**
 * Which photo a business line shows, by its pillar icon: building → platform, lightbulb →
 * solutions, brain → data; any other icon (or none) shows no photo. Kept in code, not the CMS:
 * changing a pillar's icon in /admin/content changes or removes its photo.
 */
export function pillarPhoto(icon: string | null | undefined): LinePhotoKey | null {
  switch (icon) {
    case 'building':
      return 'platform'
    case 'lightbulb':
      return 'solutions'
    case 'brain':
      return 'data'
    default:
      return null
  }
}

/**
 * `sizes` per variant (SHOWCASE-PLAN §3.5). Below 1024 both are full width inside the content (page width
 * less at least 40px of padding: phones have no spine indent).
 * - `stage`: the photo a line's featured card overlaps (columns 6-12 from 1024; ~670px at 1440).
 * - `banner`: a line without a featured card (a business line with no system category, or a line
 *   with no online system), beside its heading text from 1024.
 */
export const LINE_PHOTO_SIZES = {
  stage: '(min-width: 1280px) 680px, (min-width: 1024px) 520px, calc(100vw - 40px)',
  banner: '(min-width: 1280px) 680px, (min-width: 1024px) 460px, calc(100vw - 40px)',
} as const

export interface LinePhotoProps {
  photo: LinePhotoKey
  /** `stage`: behind the line's featured card. `banner`: in the line's heading band. */
  variant: keyof typeof LINE_PHOTO_SIZES
}

/**
 * A business line's photograph (Server Component). Decorative (alt=""), lazy (below the fold),
 * filling a box reserved by CSS (a height or an aspect-ratio), so it never shifts the layout. A 1px
 * inner hairline and a bottom gradient sit over it (landing.css `.lph`); where scroll-driven
 * animations run and motion is allowed, the image drifts ±4% with the scroll (CSS only, `dx-par`).
 */
export default function LinePhoto({ photo, variant }: LinePhotoProps) {
  const { props } = getImageProps({ src: LINE_PHOTOS[photo], alt: '', fill: true, sizes: LINE_PHOTO_SIZES[variant] })
  return (
    <div aria-hidden="true" className={cn('lph', variant === 'stage' ? 'lph-stage' : 'lph-banner')} data-line-photo={photo}>
      {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps (next/image) markup, no client JS */}
      <img {...props} alt="" className="lph-img" />
    </div>
  )
}
