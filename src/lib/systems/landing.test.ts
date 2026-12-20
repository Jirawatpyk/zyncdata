import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockSystem } from '@/lib/test-utils/mock-factories'
import { publicSystemSchema } from '@/lib/validations/system'

vi.mock('@/lib/systems/queries', () => ({
  getEnabledSystems: vi.fn(),
  getEnabledPublicSystems: vi.fn(),
  getEnabledSystemUrlsAsService: vi.fn(),
}))

import { getEnabledPublicSystems, getEnabledSystems, getEnabledSystemUrlsAsService } from '@/lib/systems/queries'
import {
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

  it('signed in: every live system has its url; coming-soon systems carry no url key at all', () => {
    const out = toLandingSystems(systems, true)
    expect(out.map((s) => s.url)).toEqual([
      'https://tinedy.example.com',
      undefined,
      'https://eneos.example.com',
      'https://voca.example.com',
    ])
    expect(Object.prototype.hasOwnProperty.call(out[1], 'url')).toBe(false)
    const json = JSON.stringify(out)
    expect(json).not.toContain('projectv.example.com')
    expect(json).not.toContain('/coming-soon')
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

const publicSystems = systems.map((s) => publicSystemSchema.parse(s))

describe('getLandingSystems', () => {
  beforeEach(() => {
    vi.mocked(getEnabledSystems).mockReset()
    vi.mocked(getEnabledPublicSystems).mockReset()
    vi.mocked(getEnabledSystems).mockResolvedValue(systems)
    vi.mocked(getEnabledPublicSystems).mockResolvedValue(publicSystems)
  })

  it('[P0] signed out: reads the URL-less columns only (the anon role cannot read url)', async () => {
    const out = await getLandingSystems({ isAuthenticated: false })
    expect(getEnabledPublicSystems).toHaveBeenCalled()
    expect(getEnabledSystems).not.toHaveBeenCalled()
    expect(out).toHaveLength(4)
    expect(out.some((s) => 'url' in s)).toBe(false)
  })

  it('signed in: reads the systems with their URLs and applies the URL rule', async () => {
    const signedIn = await getLandingSystems({ isAuthenticated: true })
    expect(getEnabledSystems).toHaveBeenCalled()
    expect(getEnabledPublicSystems).not.toHaveBeenCalled()
    expect(signedIn.map((s) => typeof s.url === 'string')).toEqual([true, false, true, true])
  })
})

describe('getEnabledSystemUrlKeys', () => {
  beforeEach(() => {
    vi.mocked(getEnabledSystems).mockReset()
    vi.mocked(getEnabledSystemUrlsAsService).mockReset()
    vi.mocked(getEnabledSystemUrlsAsService).mockResolvedValue(systems.map((s) => s.url))
  })

  it('returns the normalised URL of every enabled system (service-role read), coming soon included', async () => {
    const keys = await getEnabledSystemUrlKeys()
    expect(getEnabledSystemUrlsAsService).toHaveBeenCalled()
    expect(getEnabledSystems).not.toHaveBeenCalled()
    expect([...(keys ?? [])].sort()).toEqual([
      'https://eneos.example.com',
      'https://projectv.example.com',
      'https://tinedy.example.com',
      'https://voca.example.com',
    ])
  })

  it('fails closed: null (hide every pillar link) when the service-role read fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(getEnabledSystemUrlsAsService).mockRejectedValue(new Error('no service key'))
    expect(await getEnabledSystemUrlKeys()).toBeNull()
    spy.mockRestore()
  })
})
