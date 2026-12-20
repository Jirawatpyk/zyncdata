import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import HeroPhoto, { HERO_TALL_MEDIA } from './HeroPhoto'

describe('HeroPhoto', () => {
  it('is one decorative <picture>: the tall crop below 1024 (<source>), the wide crop as the <img>', () => {
    const { container } = render(<HeroPhoto />)
    const wrap = container.querySelector('.hph')!
    expect(wrap).toHaveAttribute('aria-hidden', 'true')
    const sources = container.querySelectorAll('picture > source')
    expect(sources).toHaveLength(1)
    expect(sources[0]).toHaveAttribute('media', HERO_TALL_MEDIA)
    expect(HERO_TALL_MEDIA).toBe('(max-width: 1023px)')
    expect(sources[0].getAttribute('srcset')).toMatch(/hero-tall\.jpg/)
    expect(sources[0]).toHaveAttribute('sizes', '100vw')
    const img = container.querySelector('picture > img')!
    expect(img.getAttribute('src')).toMatch(/hero-wide\.jpg/)
    expect(img.getAttribute('srcset')).toMatch(/hero-wide\.jpg/)
    expect(img).toHaveAttribute('sizes', '100vw')
    expect(img).toHaveAttribute('alt', '')
  })

  it('is the LCP candidate: eager and high priority, never lazy', () => {
    const { container } = render(<HeroPhoto />)
    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('loading', 'eager')
    expect(img).toHaveAttribute('fetchpriority', 'high')
  })

  it('uses the default image quality (Next 16 allows only the configured qualities)', () => {
    const { container } = render(<HeroPhoto />)
    const urls = [container.querySelector('img')!.getAttribute('srcset'), container.querySelector('source')!.getAttribute('srcset')].join(' ')
    expect(urls).toMatch(/q=75/)
    expect(urls).not.toMatch(/q=(?!75)\d+/)
  })

  it('carries the colour blend and the scrim over the photo, and no text', () => {
    const { container } = render(<HeroPhoto />)
    expect(container.querySelector('.hph-tint')).toBeInTheDocument()
    expect(container.querySelector('.hph-scrim')).toBeInTheDocument()
    expect(container.textContent).toBe('')
  })
})
