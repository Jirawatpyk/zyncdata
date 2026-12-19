import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockSystem } from '@/lib/test-utils/mock-factories'

vi.mock('@/lib/systems/queries', () => ({ getEnabledSystems: vi.fn() }))

import { getEnabledSystems } from '@/lib/systems/queries'
import {
  comingSoonHref,
  getEnabledSystemUrlKeys,
  getLandingSystems,
  toLandingStatus,
  toLandingSystems,
} from './landing'

const systems = [
  createMockSystem({
    id: '00000000-0000-4000-a000-000000000001',
    name: 'TINEDY',
    url: 'https://tinedy.example.com',
    status: 'online',
    lastCheckedAt: '2026-12-19T10:00:00Z',
    logoUrl: '/logos/tinedy.svg',
    category: 'dxt_smart_platform',
    displayOrder: 1,
  }),
  createMockSystem({
    id: '00000000-0000-4000-a000-000000000002',
    name: 'Project V',
    url: 'https://projectv.example.com',
    status: 'coming_soon',
    category: 'dxt_smart_platform',
    displayOrder: 2,
  }),
  createMockSystem({
    id: '00000000-0000-4000-a000-000000000003',
    name: 'ENEOS',
    url: 'https://eneos.example.com',
    status: 'offline',
    category: 'dxt_solutions',
    displayOrder: 3,
  }),
  createMockSystem({
    id: '00000000-0000-4000-a000-000000000004',
    name: 'VOCA',
    url: 'https://voca.example.com',
    status: null,
    category: null,
    displayOrder: 4,
  }),
]

describe('toLandingStatus', () => {
  it('keeps online, offline and coming_soon; anything else is unknown (null)', () => {
    expect(toLandingStatus('online')).toBe('online')
    expect(toLandingStatus('offline')).toBe('offline')
    expect(toLandingStatus('coming_soon')).toBe('coming_soon')
    expect(toLandingStatus(null)).toBeNull()
    expect(toLandingStatus('degraded')).toBeNull()
  })
})

describe('toLandingSystems', () => {
  it('signed out: no object has a url key at all, and no system URL appears anywhere', () => {
    const out = toLandingSystems(systems, false)
    for (const s of out) expect(Object.prototype.hasOwnProperty.call(s, 'url')).toBe(false)
    const json = JSON.stringify(out)
    for (const s of systems) expect(json).not.toContain(s.url)
  })

  it('signed in: every system has a url; coming-soon systems link to /coming-soon, never their own URL', () => {
    const out = toLandingSystems(systems, true)
    expect(out.map((s) => s.url)).toEqual([
      'https://tinedy.example.com',
      '/coming-soon?system=Project%20V',
      'https://eneos.example.com',
      'https://voca.example.com',
    ])
    expect(JSON.stringify(out)).not.toContain('projectv.example.com')
  })

  it('keeps the query order and maps the fields the landing uses', () => {
    const out = toLandingSystems(systems, false)
    expect(out.map((s) => s.name)).toEqual(['TINEDY', 'Project V', 'ENEOS', 'VOCA'])
    expect(out[0]).toEqual({
      id: '00000000-0000-4000-a000-000000000001',
      name: 'TINEDY',
      description: systems[0].description,
      status: 'online',
      lastCheckedAt: '2026-12-19T10:00:00Z',
      logoUrl: '/logos/tinedy.svg',
      category: 'dxt_smart_platform',
    })
    expect(out.map((s) => s.status)).toEqual(['online', 'coming_soon', 'offline', null])
  })
})

describe('comingSoonHref', () => {
  it('encodes the name as a query value', () => {
    expect(comingSoonHref('A&B / C')).toBe('/coming-soon?system=A%26B%20%2F%20C')
  })
})

describe('getLandingSystems', () => {
  beforeEach(() => {
    vi.mocked(getEnabledSystems).mockReset()
    vi.mocked(getEnabledSystems).mockResolvedValue(systems)
  })

  it('reads the enabled systems and applies the URL rule', async () => {
    const out = await getLandingSystems({ isAuthenticated: false })
    expect(getEnabledSystems).toHaveBeenCalled()
    expect(out).toHaveLength(4)
    expect(out.some((s) => 'url' in s)).toBe(false)
    const signedIn = await getLandingSystems({ isAuthenticated: true })
    expect(signedIn.every((s) => typeof s.url === 'string')).toBe(true)
  })
})

describe('getEnabledSystemUrlKeys', () => {
  beforeEach(() => {
    vi.mocked(getEnabledSystems).mockReset()
    vi.mocked(getEnabledSystems).mockResolvedValue(systems)
  })

  it('returns the normalised URL of every enabled system, coming soon included', async () => {
    const keys = await getEnabledSystemUrlKeys()
    expect([...keys].sort()).toEqual([
      'https://eneos.example.com',
      'https://projectv.example.com',
      'https://tinedy.example.com',
      'https://voca.example.com',
    ])
  })
})
