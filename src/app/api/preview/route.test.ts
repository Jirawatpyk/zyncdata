import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createMockAuth,
  createMockLandingPageContent,
  createMockHeroContent,
  createMockFooterContent,
  createMockPillarsContent,
  createMockPillarItem,
  createMockSystemsContent,
  createMockContactContent,
  createMockSystem,
} from '@/lib/test-utils/mock-factories'
import type { LandingPageContent } from '@/lib/content/queries'
import { HERO_COPY_DEFAULTS } from '@/lib/validations/content'
import type { System } from '@/lib/validations/system'

vi.mock('@/lib/auth/guard', () => ({
  requireApiAuth: vi.fn(),
  isAuthError: vi.fn((result: unknown) => result instanceof Response),
}))

vi.mock('@/lib/systems/queries', () => ({
  // landing.ts (toLandingStatus) also imports the signed-out reads; the preview never calls them
  getEnabledPublicSystems: vi.fn(),
  getEnabledSystemUrlsAsService: vi.fn(),
  getEnabledSystems: vi.fn().mockResolvedValue([
    {
      id: '1',
      name: 'Test System',
      url: 'https://example.com',
      logoUrl: null,
      description: 'A test system',
      status: 'healthy',
      lastCheckedAt: '2026-01-01T00:00:00Z',
      category: 'dxt_smart_platform',
    },
  ]),
}))
vi.mock('server-only', () => ({}))

import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { getEnabledSystems } from '@/lib/systems/queries'
import { POST } from './route'

/**
 * POST a preview payload as an admin and return the parsed { data, error } body. Systems come in
 * display order (an array), or grouped by category for brevity (flattened in key order).
 */
async function postPreview(payload: unknown, systems?: System[] | Record<string, System[]>) {
  vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
  vi.mocked(isAuthError).mockReturnValue(false)
  if (systems) vi.mocked(getEnabledSystems).mockResolvedValueOnce(Array.isArray(systems) ? systems : Object.values(systems).flat())

  const response = await POST(new Request('http://localhost/api/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }))
  return { status: response.status, body: await response.json() as { data: string | null; error: unknown } }
}

describe('POST /api/preview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should return 401 when not authenticated', async () => {
    const unauthorizedResponse = Response.json(
      { data: null, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } },
      { status: 401 },
    )
    vi.mocked(requireApiAuth).mockResolvedValue(unauthorizedResponse as never)
    vi.mocked(isAuthError).mockReturnValue(true)

    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createMockLandingPageContent()),
    })

    const response = await POST(request)
    expect(response.status).toBe(401)
  })

  it('should return 400 when body is invalid', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invalid: true }),
    })

    const response = await POST(request)
    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body.error).toBeTruthy()
    expect(body.data).toBeNull()
  })

  it('should return HTML string on valid request', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const mockContent = createMockLandingPageContent()
    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mockContent),
    })

    const response = await POST(request)
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.error).toBeNull()
    expect(body.data).toContain('<!DOCTYPE html>')
    expect(body.data).toContain('PREVIEW - Not Published')
  })

  it('should include hero content in HTML', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const mockContent = createMockLandingPageContent({
      hero: createMockHeroContent({ title: 'Custom Title', subtitle: 'Custom Subtitle', description: 'Custom Desc' }),
    })
    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mockContent),
    })

    const response = await POST(request)
    const body = await response.json()
    expect(body.data).toContain('Custom Title')
    expect(body.data).toContain('Custom Subtitle')
    expect(body.data).toContain('Custom Desc')
  })

  it('should apply theme CSS variables in HTML', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const mockContent = createMockLandingPageContent({
      theme: { colorScheme: 'ocean-blue', font: 'inter', logoUrl: null, faviconUrl: null },
    })
    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mockContent),
    })

    const response = await POST(request)
    const body = await response.json()
    expect(body.data).toContain('--dxt-primary')
    expect(body.data).toContain('#0077b6') // ocean-blue primary
  })

  it('should include footer content in HTML', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const mockContent = createMockLandingPageContent({
      footer: createMockFooterContent({ copyright: '2026 Test Corp', contactEmail: 'test@corp.com', links: [] }),
    })
    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mockContent),
    })

    const response = await POST(request)
    const body = await response.json()
    expect(body.data).toContain('2026 Test Corp')
    expect(body.data).toContain('test@corp.com')
  })

  it('should wrap response in { data, error } format', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createMockLandingPageContent()),
    })

    const response = await POST(request)
    const body = await response.json()
    expect(body).toHaveProperty('data')
    expect(body).toHaveProperty('error')
  })

  it('should return 400 when body is not valid JSON', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-valid-json{{{',
    })

    const response = await POST(request)
    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body.error.message).toBe('Invalid JSON body')
    expect(body.data).toBeNull()
  })

  it('should include Google Fonts link for the selected font', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    // Default font is 'nunito'
    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createMockLandingPageContent()),
    })

    const response = await POST(request)
    const body = await response.json()
    expect(body.data).toContain('fonts.googleapis.com')
    expect(body.data).toContain('family=Nunito')

    // Test with inter font
    const interRequest = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createMockLandingPageContent({
        theme: { colorScheme: 'dxt-default', font: 'inter', logoUrl: null, faviconUrl: null },
      })),
    })

    const interResponse = await POST(interRequest)
    const interBody = await interResponse.json()
    expect(interBody.data).toContain('family=Inter')
  })

  it('should escape HTML in content to prevent XSS', async () => {
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(isAuthError).mockReturnValue(false)

    const xssPayload = createMockLandingPageContent({
      hero: createMockHeroContent({
        title: '<script>alert("xss")</script>',
        subtitle: '"><img src=x onerror=alert(1)>',
        description: "Normal description with 'quotes'",
      }),
    })
    const request = new Request('http://localhost/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(xssPayload),
    })

    const response = await POST(request)
    const body = await response.json()
    expect(body.data).not.toContain('<script>')
    expect(body.data).toContain('&lt;script&gt;')
    expect(body.data).not.toContain('<img')
    expect(body.data).toContain('&lt;img')
    expect(body.data).toContain('&#039;quotes&#039;')
  })
})

describe('POST /api/preview — landing redesign copy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('uses hero.statement as the H1 and keeps hero.title in the page title', async () => {
    const { body } = await postPreview(createMockLandingPageContent({
      hero: createMockHeroContent({ title: 'Admin Title', statement: 'One portal for everything.' }),
    }))

    expect(body.data).toContain('One portal for everything.</h1>')
    expect(body.data).toContain('<title>Preview - Admin Title</title>')
  })

  it('fills the hero status line from the systems, or shows legend.liveNone with none', async () => {
    const systems = {
      dxt_smart_platform: [
        createMockSystem({ name: 'A', status: 'online' }),
        createMockSystem({ name: 'B', status: 'coming_soon' }),
      ],
    }
    const { body } = await postPreview(createMockLandingPageContent(), systems)
    expect(body.data).toContain('2 systems: 1 online, 1 coming soon')

    const empty = await postPreview(createMockLandingPageContent({
      hero: createMockHeroContent({ legend: { ...HERO_COPY_DEFAULTS.legend, lastCheck: 'x', liveNone: 'Nothing live yet' } }),
    }), {})
    expect(empty.body.data).toContain('Nothing live yet')
  })

  it('groups systems under the pillar of their category, with coming-soon chips and a catch-all row', async () => {
    const content = createMockLandingPageContent({
      pillars: createMockPillarsContent({
        pipelineLabel: 'Pipeline label',
        otherHeading: 'Other heading',
        emptyText: 'Empty pillar text',
        items: [
          createMockPillarItem({ title: 'Platform', category: 'dxt_smart_platform', url: null }),
          createMockPillarItem({ title: 'Game', category: 'dxt_game', url: null }),
        ],
      }),
      systems: createMockSystemsContent({ signInCta: 'Sign in CTA' }),
    })
    const { body } = await postPreview(content, [
      createMockSystem({ name: 'Unknown One', status: null, category: 'dxt_smart_platform' }),
      createMockSystem({ name: 'Live One', status: 'online', category: 'dxt_smart_platform' }),
      createMockSystem({ name: 'Soon One', status: 'coming_soon', category: 'dxt_smart_platform' }),
      createMockSystem({ name: 'Unclaimed', status: 'offline', category: 'dxt_solutions' }),
      createMockSystem({ name: 'No Category', status: null, category: null }),
    ])
    const html = body.data ?? ''

    // Platform row: live card with status word and CTA, then the coming-soon chip
    const platform = html.slice(html.indexOf('>Platform</h3>'), html.indexOf('>Game</h3>'))
    expect(platform).toContain('Live One')
    expect(platform).toContain('Online')
    expect(platform).toContain('Sign in CTA')
    expect(platform).toContain('Pipeline label')
    expect(platform).toContain('Soon One')
    // The landing's row meta (rowMeta): coming-soon systems count toward the total only
    expect(platform).toContain('3 systems, 1 online, 1 status unknown')
    expect(platform).not.toContain('coming soon</p>')
    // Cards in the landing's order: online before status unknown, whatever the display order
    expect(platform.indexOf('Live One')).toBeLessThan(platform.indexOf('Unknown One'))

    // Game pillar has no systems: empty state
    const game = html.slice(html.indexOf('>Game</h3>'), html.indexOf('>Other heading</h3>'))
    expect(game).toContain('Empty pillar text')

    // Systems whose category no pillar claims land in the catch-all row
    const other = html.slice(html.indexOf('>Other heading</h3>'))
    expect(other).toContain('Unclaimed')
    expect(other).toContain('No Category')
    expect(other).toContain('Status unknown')
  })

  it('shows systems.empty when there are no systems at all, and no per-row empty text (as the landing)', async () => {
    const { body } = await postPreview(createMockLandingPageContent({
      systems: createMockSystemsContent({ empty: 'No systems yet copy' }),
      pillars: createMockPillarsContent({ emptyText: 'Empty pillar text' }),
    }), [])

    expect(body.data).toContain('No systems yet copy')
    expect(body.data).not.toContain('Empty pillar text')
  })

  it('pillar link text drops www. from the domain, as the landing does', async () => {
    const { body } = await postPreview(createMockLandingPageContent({
      pillars: createMockPillarsContent({
        visit: 'Visit {domain}',
        items: [createMockPillarItem({ title: 'P', url: 'https://www.dxt-solutions.example/x', linkLabel: '' })],
      }),
    }))

    expect(body.data).toContain('Visit dxt-solutions.example')
    expect(body.data).not.toContain('Visit www.')
  })

  it('renders the pillar link with linkLabel, or pillars.visit filled with the domain', async () => {
    const { body } = await postPreview(createMockLandingPageContent({
      pillars: createMockPillarsContent({
        visit: 'Go to {domain}',
        items: [
          createMockPillarItem({ title: 'With label', url: 'https://a.example.com/x', linkLabel: 'Custom link' }),
          createMockPillarItem({ title: 'Default label', url: 'https://b.example.com/' }),
        ],
      }),
    }))

    expect(body.data).toContain('href="https://a.example.com/x"')
    expect(body.data).toContain('Custom link')
    expect(body.data).toContain('Go to b.example.com')
  })

  it('hides a pillar link that points at an enabled system, as the signed-out landing does', async () => {
    const sys = (id: string, url: string) =>
      createMockSystem({ id, name: `System ${id}`, url, category: 'dxt_smart_platform' })
    const { body } = await postPreview(createMockLandingPageContent({
      pillars: createMockPillarsContent({
        visit: 'Visit {domain}',
        items: [
          // Same as a system's URL except for case and the trailing slash: hidden with its label
          createMockPillarItem({ title: 'Matches', category: 'dxt_smart_platform', url: 'https://BA-SLS.Example.dev/', linkLabel: 'Sign in at SLS' }),
          createMockPillarItem({ title: 'Own site', category: 'dxt_game', url: 'https://game.example.com/', linkLabel: '' }),
        ],
      }),
    }), [sys('a', 'https://ba-sls.example.dev'), sys('b', 'https://other.example.com/app')])
    const html = body.data ?? ''

    expect(html).not.toContain('ba-sls.example.dev')
    expect(html).not.toContain('BA-SLS')
    expect(html).not.toContain('Sign in at SLS')
    // A pillar link that is not a system's address still shows
    expect(html).toContain('href="https://game.example.com/"')
    expect(html).toContain('Visit game.example.com')
    // and no system URL reaches the preview either way
    expect(html).not.toContain('other.example.com')
  })

  it('renders the contact form and closing section copy', async () => {
    const { body } = await postPreview(createMockLandingPageContent({
      contact: createMockContactContent({ heading: 'Closing heading', lead: 'Closing lead', emailLead: 'Write to' }),
      footer: createMockFooterContent({ contactEmail: 'team@dxt.example' }),
    }))
    const html = body.data ?? ''

    expect(html).toContain('Talk to DxT')
    expect(html).toContain('Work email')
    expect(html).toContain('Send to DxT')
    expect(html).toContain('Closing heading')
    expect(html).toContain('Closing lead')
    expect(html).toContain('Write to <a href="mailto:team@dxt.example"')
  })

  it('hides the reply-time note and privacy link while their facts are empty', async () => {
    const { body } = await postPreview(createMockLandingPageContent({
      contact: createMockContactContent({ replyTime: '', privacyUrl: '' }),
    }))

    expect(body.data).not.toContain('We reply within')
    expect(body.data).not.toContain('{replyTime}')
    expect(body.data).not.toContain('How we use your details')
  })

  it('shows the reply-time note and privacy links once the facts are set', async () => {
    const contact = createMockContactContent({ replyTime: '2 working days', privacyUrl: 'https://dxt.example/privacy' })
    contact.form.privacyLinkText = 'Privacy policy'
    const { body } = await postPreview(createMockLandingPageContent({
      contact,
      footer: createMockFooterContent({ privacyLinkText: 'Footer privacy' }),
    }))

    expect(body.data).toContain('We reply within 2 working days.')
    expect(body.data).toContain('How we use your details:')
    expect(body.data).toContain('href="https://dxt.example/privacy"')
    expect(body.data).toContain('Privacy policy')
    expect(body.data).toContain('Footer privacy')
  })

  it('uses the no-email sign-in help when no contact email is set', async () => {
    const footer = createMockFooterContent({ contactEmail: undefined, signInHelpNoEmail: 'Stuck?', signInHelpLink: 'Message us' })
    const { body } = await postPreview(createMockLandingPageContent({ footer }))

    expect(body.data).toContain('Stuck? <a href="#contact"')
    expect(body.data).toContain('Message us')
    expect(body.data).not.toContain('mailto:')
  })

  it('renders the descriptor and nav labels in header and footer', async () => {
    const footer = createMockFooterContent({ descriptor: 'Custom Descriptor' })
    footer.nav = { systems: 'Nav Systems', contact: 'Nav Contact', signIn: 'Nav Sign in', mySystems: 'Mine' }
    const { body } = await postPreview(createMockLandingPageContent({ footer }))
    const html = body.data ?? ''

    expect(html.match(/Custom Descriptor/g)).toHaveLength(2)
    expect(html).toContain('Nav Systems')
    expect(html).toContain('Nav Contact')
    expect(html).toContain('Nav Sign in')
  })

  it('never emits non-https links from stored URLs', async () => {
    const { body } = await postPreview(createMockLandingPageContent({
      pillars: createMockPillarsContent({
        items: [createMockPillarItem({ title: 'P', url: 'http://plain.example.com/', linkLabel: 'Plain link' })],
      }),
      footer: createMockFooterContent({ links: [{ label: 'Bad link', url: 'javascript:alert(1)' }] }),
    }))

    expect(body.data).not.toContain('javascript:')
    expect(body.data).not.toContain('http://plain.example.com/')
    expect(body.data).toContain('Bad link')
    // As on the landing: a pillar whose URL is not https shows no link at all
    expect(body.data).not.toContain('Plain link')
  })

  it('accepts a payload without the contact section (cached before it existed)', async () => {
    const withoutContact: Partial<LandingPageContent> = createMockLandingPageContent()
    delete withoutContact.contact
    const { status, body } = await postPreview(withoutContact)

    expect(status).toBe(200)
    expect(body.data).toContain('Contact DxT')
  })

  it('returns 400 when contact.privacyUrl is not https', async () => {
    const { status } = await postPreview(createMockLandingPageContent({
      contact: createMockContactContent({ privacyUrl: 'http://dxt.example/privacy' }),
    }))

    expect(status).toBe(400)
  })

  it('escapes new copy in every section', async () => {
    const xss = '<img src=x onerror=alert(1)>'
    const content: LandingPageContent = createMockLandingPageContent({
      hero: createMockHeroContent({ statement: xss }),
      pillars: createMockPillarsContent({ otherHeading: xss, items: [createMockPillarItem({ linkLabel: xss })] }),
      systems: createMockSystemsContent({ signedOutNote: xss }),
      contact: createMockContactContent({ heading: xss }),
      footer: createMockFooterContent({ descriptor: xss }),
    })
    const { body } = await postPreview(content, {
      other: [createMockSystem({ name: xss, status: 'online' })],
    })

    expect(body.data).not.toContain('<img')
    expect(body.data?.match(/&lt;img src=x onerror=alert\(1\)&gt;/g)?.length).toBeGreaterThanOrEqual(7)
  })
})
