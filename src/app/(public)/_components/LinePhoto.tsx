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

/** Below 1024 both variants are a full-width 2:1 banner between the line's text and its cards */
const NARROW = '(min-width: 768px) 704px, calc(100vw - 32px)'
/** `sizes` per variant: the 3:2 tile under the text (340px column), or the banner in the systems column */
export const LINE_PHOTO_SIZES = {
  tile: `(min-width: 1024px) 340px, ${NARROW}`,
  banner: `(min-width: 1024px) 860px, ${NARROW}`,
} as const

export interface LinePhotoProps {
  photo: LinePhotoKey
  /**
   * `tile`: a line with systems; from 1024 a 3:2 tile under its text in the left column.
   * `banner`: a line without a system category; from 1024 it fills the systems column.
   */
  variant: keyof typeof LINE_PHOTO_SIZES
}

/**
 * A business line's photograph (Server Component). Decorative (alt=""), lazy (below the fold),
 * filling a parent whose box is reserved by CSS (aspect-ratio or min-height), so it never shifts
 * the layout. Radius 24px, a 1px inner hairline and a bottom gradient (landing.css `.lph`).
 */
export default function LinePhoto({ photo, variant }: LinePhotoProps) {
  const { props } = getImageProps({ src: LINE_PHOTOS[photo], alt: '', fill: true, sizes: LINE_PHOTO_SIZES[variant] })
  return (
    <div aria-hidden="true" className={cn('lph', variant === 'tile' ? 'lph-tile' : 'lph-banner')} data-line-photo={photo}>
      {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps (next/image) markup, no client JS */}
      <img {...props} alt="" className="lph-img" />
    </div>
  )
}
