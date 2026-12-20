import { describe, expect, it } from 'vitest'
import { hideSystemPillarLinks, normaliseUrl, systemUrlKeys } from './pillar-links'

describe('normaliseUrl', () => {
  it.each([
    ['https://ba-sls.eqho.dev/login', 'https://ba-sls.eqho.dev/login'],
    ['HTTPS://BA-SLS.EQHO.DEV/login/', 'https://ba-sls.eqho.dev/login'],
    ['https://ba-sls.eqho.dev:443/login', 'https://ba-sls.eqho.dev/login'],
    ['http://example.com:80/', 'http://example.com'],
    ['https://example.com', 'https://example.com'],
    ['https://example.com/', 'https://example.com'],
    ['https://example.com//', 'https://example.com'],
    ['https://example.com:8443/a', 'https://example.com:8443/a'],
    ['https://example.com/a?x=1', 'https://example.com/a?x=1'],
    ['https://example.com/a#top', 'https://example.com/a'],
    ['  https://example.com/a  ', 'https://example.com/a'],
  ])('%j -> %j', (raw, expected) => {
    expect(normaliseUrl(raw)).toBe(expected)
  })

  it('is null for nothing or something that does not parse', () => {
    expect(normaliseUrl(null)).toBeNull()
    expect(normaliseUrl(undefined)).toBeNull()
    expect(normaliseUrl('')).toBeNull()
    expect(normaliseUrl('not a url')).toBeNull()
  })

  it('keeps paths case-sensitive (only scheme and host fold)', () => {
    expect(normaliseUrl('https://Example.com/Login')).toBe('https://example.com/Login')
  })
})

describe('systemUrlKeys', () => {
  it('normalises and skips unparseable entries', () => {
    expect([...systemUrlKeys(['https://A.com/', 'nope', null, 'https://b.com/x/'])]).toEqual([
      'https://a.com',
      'https://b.com/x',
    ])
  })
})

describe('hideSystemPillarLinks', () => {
  const items = [
    { title: 'Smart Platform', url: 'https://ba-sls.eqho.dev/login', linkLabel: 'Sign in at ba-sls.eqho.dev' },
    { title: 'Solutions', url: 'https://www.dxt-solutions.com/', linkLabel: '' },
    { title: 'Game', url: null, linkLabel: '' },
  ]

  it('hides a pillar link (and its label) that matches a system URL after normalising', () => {
    const keys = systemUrlKeys(['HTTPS://BA-SLS.EQHO.DEV:443/login/', 'https://tinedy.zyncdata.app'])
    const out = hideSystemPillarLinks(items, keys)
    expect(out[0]).toEqual({ title: 'Smart Platform', url: null, linkLabel: '' })
    expect(out[1]).toBe(items[1])
    expect(out[2]).toBe(items[2])
    expect(JSON.stringify(out)).not.toContain('ba-sls')
  })

  it('keeps every link when no system matches', () => {
    const out = hideSystemPillarLinks(items, systemUrlKeys(['https://dxt-solutions.com/']))
    expect(out).toEqual(items)
  })

  it('does not treat a different path or host as a match', () => {
    const keys = systemUrlKeys(['https://ba-sls.eqho.dev/', 'https://sls.eqho.dev/login'])
    expect(hideSystemPillarLinks(items, keys)[0].url).toBe('https://ba-sls.eqho.dev/login')
  })

  it('fails closed: unknown system URLs (null keys) hide every pillar link', () => {
    const out = hideSystemPillarLinks(items, null)
    expect(out.map((i) => [i.url, i.linkLabel])).toEqual([[null, ''], [null, ''], [null, '']])
    expect(out[2]).toBe(items[2])
  })
})
