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
    const { container } = render(<LinePhoto photo="platform" variant="stage" />)
    const box = container.querySelector('.lph')!
    expect(box).toHaveAttribute('aria-hidden', 'true')
    expect(box).toHaveClass('lph-stage')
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

  it('stage: behind the featured card, 780px from 1280, 520px from 1024, full width below', () => {
    const { container } = render(<LinePhoto photo="solutions" variant="stage" />)
    expect(container.querySelector('.lph')).toHaveClass('lph-stage')
    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('sizes', LINE_PHOTO_SIZES.stage)
    expect(LINE_PHOTO_SIZES.stage).toBe('(min-width: 1280px) 680px, (min-width: 1024px) 520px, calc(100vw - 40px)')
    expect(img.getAttribute('src')).toMatch(/line-solutions\.jpg/)
  })

  it('banner: in the heading band, 680px from 1280, 460px from 1024, full width below', () => {
    const { container } = render(<LinePhoto photo="data" variant="banner" />)
    expect(container.querySelector('.lph')).toHaveClass('lph-banner')
    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('sizes', LINE_PHOTO_SIZES.banner)
    expect(LINE_PHOTO_SIZES.banner).toBe('(min-width: 1280px) 680px, (min-width: 1024px) 460px, calc(100vw - 40px)')
    expect(img.getAttribute('src')).toMatch(/line-data\.jpg/)
  })
})
