import { getImageProps } from 'next/image'

/** The hero photo's two crops (graded at export, public/landing/CREDITS.md) */
export const HERO_WIDE = { src: '/landing/hero-wide.jpg', width: 1920, height: 1146 } as const
export const HERO_TALL = { src: '/landing/hero-tall.jpg', width: 1200, height: 2400 } as const
/** Below this width the tall crop serves (the hero's one-column bands) */
export const HERO_TALL_MEDIA = '(max-width: 1023px)'

/**
 * The hero's background photograph (Server Component): one `<picture>`, the wide crop from 1024
 * (light seam behind the hub ring) and the tall crop below (seam behind the fan). It is the LCP
 * candidate, so it loads eagerly at high priority. Decorative (alt=""), absolutely placed behind
 * the hero content, with three overlays (landing.css): a primary colour blend, a readability scrim
 * (horizontal from 1024, vertical below) and a bottom fade into the charcoal below.
 */
export default function HeroPhoto() {
  const common = { alt: '', sizes: '100vw', fill: true, loading: 'eager', fetchPriority: 'high' } as const
  const {
    props: { srcSet: tall },
  } = getImageProps({ ...common, src: HERO_TALL.src })
  // The wide crop is the <img> itself: its srcset serves 1024 and up, and any browser that ignores <source>
  const { props: wide } = getImageProps({ ...common, src: HERO_WIDE.src })
  return (
    <div aria-hidden="true" className="hph">
      <picture>
        <source media={HERO_TALL_MEDIA} srcSet={tall} sizes="100vw" />
        <img {...wide} alt="" className="hph-img" />
      </picture>
      <span className="hph-tint" />
      <span className="hph-scrim" />
    </div>
  )
}
