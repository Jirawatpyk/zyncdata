import { describe, it, expect } from 'vitest'
import { buildLandingMetadata } from './metadata'
import { createMockHeroContent, createMockThemeContent } from '@/lib/test-utils/mock-factories'

function build(hero: Parameters<typeof createMockHeroContent>[0] = {}, theme: Parameters<typeof createMockThemeContent>[0] = {}) {
  return buildLandingMetadata({ hero: createMockHeroContent(hero), theme: createMockThemeContent(theme) })
}

describe('buildLandingMetadata', () => {
  it('titles the page "<site name> | <hero statement>" without the closing full stop', () => {
    const meta = build({ title: 'DxT Smart Platform & Solutions', statement: 'One portal to access and monitor all DxT systems.' })
    expect(meta.title).toBe('DxT Smart Platform & Solutions | One portal to access and monitor all DxT systems')
  })

  it('uses hero.description as the description', () => {
    const meta = build({ description: 'See which systems are live.' })
    expect(meta.description).toBe('See which systems are live.')
  })

  it('mirrors title and description into openGraph with the site name', () => {
    const meta = build({ title: 'DxT', statement: 'Hello', description: 'Desc' })
    expect(meta.openGraph).toEqual({ title: 'DxT | Hello', description: 'Desc', siteName: 'DxT', type: 'website' })
  })

  it('falls back to whichever part is non-empty', () => {
    expect(build({ title: 'DxT', statement: '  ' }).title).toBe('DxT')
    expect(build({ title: '', statement: 'Hello.' }).title).toBe('Hello')
  })

  it('turns the rich-text description into one line of plain text', () => {
    const meta = build({ description: '<p>See <strong>live</strong> systems &amp; sign in.</p><p>Or <em>talk</em> to us.</p>' })
    expect(meta.description).toBe('See live systems & sign in. Or talk to us.')
  })

  it('omits an empty description', () => {
    expect(build({ description: '   ' }).description).toBeUndefined()
    expect(build({ description: '<p></p>' }).description).toBeUndefined()
  })

  it('sets the favicon only when theme.faviconUrl is set', () => {
    expect(build().icons).toBeUndefined()
    expect(build({}, { faviconUrl: 'https://cdn.example/fav.png' }).icons).toEqual({ icon: 'https://cdn.example/fav.png' })
  })
})
