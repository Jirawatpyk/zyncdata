import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { JSX } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { publicSystemSchema } from '@/lib/validations/system'
import {
  createMockLandingPageContent,
  createMockPillarsContent,
  createMockSystem,
} from '@/lib/test-utils/mock-factories'

/**
 * The landing's URL security wiring, end to end through the real helpers: who counts as signed in
 * (getLandingViewer), the card URL rule (getLandingSystems) and the signed-out pillar-link hiding
 * (hideSystemPillarLinks + getEnabledSystemUrlKeys). Only the data sources are mocked.
 */

const mockGetUser = vi.fn()
const mockGetAal = vi.fn()
const mockGetLandingPageContent = vi.fn()
const mockGetEnabledSystems = vi.fn()
const mockGetEnabledPublicSystems = vi.fn()
const mockGetEnabledSystemUrlsAsService = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() =>
    Promise.resolve({ auth: { getUser: mockGetUser, mfa: { getAuthenticatorAssuranceLevel: mockGetAal } } }),
  ),
}))
vi.mock('@/lib/content/queries', () => ({ getLandingPageContent: () => mockGetLandingPageContent() }))
vi.mock('@/lib/systems/queries', () => ({
  getEnabledSystems: () => mockGetEnabledSystems(),
  getEnabledPublicSystems: () => mockGetEnabledPublicSystems(),
  getEnabledSystemUrlsAsService: () => mockGetEnabledSystemUrlsAsService(),
}))
vi.mock('@/lib/actions/contact', () => ({ submitContactAction: vi.fn() }))

import Home from './page'

const SYSTEMS = [
  createMockSystem({ id: '10000000-0000-4000-8000-000000000001', name: 'TINEDY', url: 'https://tinedy.example.app', status: 'online', category: 'dxt_smart_platform', lastCheckedAt: '2026-12-19T11:59:00Z' }),
  createMockSystem({ id: '10000000-0000-4000-8000-000000000002', name: 'SLS', url: 'https://ba-sls.example.dev/login', status: 'coming_soon', category: 'dxt_smart_platform' }),
  createMockSystem({ id: '10000000-0000-4000-8000-000000000003', name: 'QERP', url: 'https://qerp.example.app', status: 'offline', category: 'dxt_solutions' }),
  createMockSystem({ id: '10000000-0000-4000-8000-000000000004', name: 'VOCA', url: 'https://voca.example.app', status: null, category: null }),
]
const SYSTEM_URLS = SYSTEMS.map((s) => s.url)
// What the URL-less (anon) read returns: every field but url
const PUBLIC_SYSTEMS = SYSTEMS.map((s) => publicSystemSchema.parse(s))
const HOSTS = ['tinedy.example.app', 'ba-sls.example.dev', 'qerp.example.app', 'voca.example.app']

// Pillar 1 points at SLS's own address, spelled differently (scheme/host case, trailing slash);
// pillar 2 points at a public site that is no system.
const SLS_PILLAR_URL = 'HTTPS://BA-SLS.example.dev/login/'
const PUBLIC_PILLAR_URL = 'https://dxt-solutions.example.com/'
const content = createMockLandingPageContent({
  pillars: createMockPillarsContent({
    items: [
      { title: 'DxT Smart Platform', description: 'Platform.', url: SLS_PILLAR_URL, icon: 'building', category: 'dxt_smart_platform', linkLabel: 'Sign in at the platform' },
      { title: 'DxT Solutions', description: 'Solutions.', url: PUBLIC_PILLAR_URL, icon: 'lightbulb', category: 'dxt_solutions', linkLabel: '' },
    ],
  }),
})

const totp = { id: 'f1', factor_type: 'totp', status: 'verified' }
const USER = { id: 'u1', email: 'admin@dxt-ai.com', app_metadata: { role: 'admin' }, factors: [totp] }

function session(kind: 'out' | 'aal1' | 'aal2') {
  mockGetUser.mockResolvedValue(kind === 'out' ? { data: { user: null }, error: null } : { data: { user: USER }, error: null })
  mockGetAal.mockResolvedValue({ data: { currentLevel: kind === 'aal2' ? 'aal2' : 'aal1', nextLevel: 'aal2' }, error: null })
}

async function renderHome(): Promise<string> {
  return renderToStaticMarkup((await Home()) as JSX.Element)
}

beforeEach(() => {
  vi.clearAllMocks()
  mockGetLandingPageContent.mockResolvedValue(content)
  mockGetEnabledSystems.mockResolvedValue(SYSTEMS)
  mockGetEnabledPublicSystems.mockResolvedValue(PUBLIC_SYSTEMS)
  mockGetEnabledSystemUrlsAsService.mockResolvedValue(SYSTEM_URLS)
})

describe('Home (landing URL security wiring)', () => {
  it.each(['out', 'aal1'] as const)(
    '[P0] signed out (%s): no system URL or host anywhere, the matching pillar link hidden',
    async (kind) => {
      session(kind)
      const html = await renderHome()
      for (const url of SYSTEM_URLS) expect(html).not.toContain(url)
      for (const host of HOSTS) expect(html.toLowerCase()).not.toContain(host)
      expect(html).not.toContain('Sign in at the platform')
      expect(html).not.toContain('/coming-soon')
      // the non-system pillar link stays; cards go to sign-in with the card as return target
      expect(html).toContain(`href="${PUBLIC_PILLAR_URL}"`)
      expect(html).toContain('href="/auth/login?next=%2F%23sy-10000000-0000-4000-8000-000000000001"')
      // the data paths: no read that names url as the visitor; URLs only via the service role
      expect(mockGetEnabledSystems).not.toHaveBeenCalled()
      expect(mockGetEnabledPublicSystems).toHaveBeenCalled()
      expect(mockGetEnabledSystemUrlsAsService).toHaveBeenCalled()
    },
  )

  it('[P0] signed out, system URLs unreadable: every pillar link is hidden (fails closed)', async () => {
    session('out')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockGetEnabledSystemUrlsAsService.mockRejectedValue(new Error('service role unavailable'))
    const html = await renderHome()
    expect(html).not.toContain('Sign in at the platform')
    expect(html).not.toContain(`href="${PUBLIC_PILLAR_URL}"`)
    for (const host of HOSTS) expect(html.toLowerCase()).not.toContain(host)
    spy.mockRestore()
  })

  it('[P0] signed in (aal2): real card URLs, the pillar link shown, coming soon links nowhere', async () => {
    session('aal2')
    const html = await renderHome()
    expect(html).toContain('href="https://tinedy.example.app"')
    expect(html).toContain('href="https://voca.example.app"')
    expect(html).toContain(`href="${SLS_PILLAR_URL}"`)
    expect(html).toContain('Sign in at the platform')
    expect(html).not.toContain('/coming-soon')
    // coming soon and offline never carry their own address, even signed in
    expect(html).not.toContain('https://ba-sls.example.dev/login"')
    expect(html).not.toContain('qerp.example.app')
    expect(html).not.toContain('/auth/login?next=')
    expect(mockGetEnabledPublicSystems).not.toHaveBeenCalled()
    expect(mockGetEnabledSystemUrlsAsService).not.toHaveBeenCalled()
  })

  it('one health-check run reads as one time: every check time is snapped to the newest, once', async () => {
    session('out')
    const run = [
      { ...PUBLIC_SYSTEMS[0], lastCheckedAt: '2026-12-19 11:59:00+00' },
      { ...PUBLIC_SYSTEMS[1], lastCheckedAt: '2026-12-19 11:58:10+00' },
      { ...PUBLIC_SYSTEMS[2], lastCheckedAt: '2026-12-19 11:57:30+00' },
      { ...PUBLIC_SYSTEMS[3], lastCheckedAt: '2026-12-19 11:58:59+00' },
    ]
    mockGetEnabledPublicSystems.mockResolvedValue(run)
    const html = await renderHome()
    const times = [...html.matchAll(/<time datetime="([^"]+)"/gi)].map((m) => m[1])
    expect(times.length).toBeGreaterThan(1)
    expect(new Set(times)).toEqual(new Set(['2026-12-19T11:59:00.000Z']))
    // the absolute time (visitor's time zone) is never in the server HTML
    expect(html).not.toMatch(/<time[^>]* title=/)
  })
})

