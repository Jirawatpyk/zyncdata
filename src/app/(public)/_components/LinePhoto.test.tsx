import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import LinePhoto, { LINE_PHOTO_SIZES, pillarPhoto } from './LinePhoto'

describe('pillarPhoto', () => {
  it('maps the pillar icon to its photo: building, lightbulb, brain', () => {
    expect(pillarPhoto('building')).toBe('platform')
    expect(pillarPhoto('lightbulb')).toBe('solutions')
    expect(pillarPhoto('brain')).toBe('data')
  })

  it('any other icon, or none, has no photo', () => {
    expect(pillarPhoto('gamepad')).toBeNull()
    expect(pillarPhoto('')).toBeNull()
    expect(pillarPhoto(undefined)).toBeNull()
    expect(pillarPhoto(null)).toBeNull()
  })
})

describe('LinePhoto', () => {
  it('is a decorative, lazy image that fills its reserved box', () => {
    const { container } = render(<LinePhoto photo="platform" variant="tile" />)
    const box = container.querySelector('.lph')!
    expect(box).toHaveAttribute('aria-hidden', 'true')
    expect(box).toHaveClass('lph-tile')
    expect(box).toHaveAttribute('data-line-photo', 'platform')
    const img = box.querySelector('img')!
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img.getAttribute('src')).toMatch(/line-platform\.jpg/)
    // fill: absolutely placed over the box, so the image never sizes (or shifts) the layout
    expect(img.style.position).toBe('absolute')
    expect(img.style.width).toBe('100%')
    expect(img.style.height).toBe('100%')
  })

  it('tile: 340px from 1024, the full-width banner below', () => {
    const { container } = render(<LinePhoto photo="solutions" variant="tile" />)
    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('sizes', LINE_PHOTO_SIZES.tile)
    expect(LINE_PHOTO_SIZES.tile).toBe('(min-width: 1024px) 340px, (min-width: 768px) 704px, calc(100vw - 32px)')
    expect(img.getAttribute('src')).toMatch(/line-solutions\.jpg/)
  })

  it('banner: the systems column (860px) from 1024, the full-width banner below', () => {
    const { container } = render(<LinePhoto photo="data" variant="banner" />)
    expect(container.querySelector('.lph')).toHaveClass('lph-banner')
    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('sizes', LINE_PHOTO_SIZES.banner)
    expect(LINE_PHOTO_SIZES.banner).toBe('(min-width: 1024px) 860px, (min-width: 768px) 704px, calc(100vw - 32px)')
    expect(img.getAttribute('src')).toMatch(/line-data\.jpg/)
  })
})
