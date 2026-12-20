/**
 * Content Section API Route Guardrail Tests (PATCH /api/content/[section])
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import {
  createMockAuth,
  createMockHeroContent,
  createMockThemeContent,
  createMockPillarItem,
  createMockPillarsContent,
  createMockSystemsContent,
  createMockContactContent,
  createMockFooterContent,
} from '@/lib/test-utils/mock-factories'
import {
  DUPLICATE_PILLAR_CATEGORY_MESSAGE,
  FOOTER_LINK_URL_MESSAGE,
  REQUIRED_COPY_MESSAGE,
  heroContentSchema,
  pillarsContentSchema,
  systemsContentSchema,
  contactContentSchema,
  footerContentSchema,
} from '@/lib/validations/content'

vi.mock('@/lib/auth/guard', () => ({
  requireApiAuth: vi.fn(),
  isAuthError: vi.fn((result) => result instanceof NextResponse),
}))

vi.mock('@/lib/content/mutations', () => ({
  updateSectionContent: vi.fn(),
}))

import { PATCH } from './route'
import { requireApiAuth } from '@/lib/auth/guard'
import { updateSectionContent } from '@/lib/content/mutations'

function makeRequest(body: unknown): Request {
  return new Request('http://localhost/api/content/hero', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function makeParams(section: string): { params: Promise<{ section: string }> } {
  return { params: Promise.resolve({ section }) }
}

function mockUpdateOk(section: string) {
  vi.mocked(updateSectionContent).mockResolvedValue({
    id: '1', section_name: section, content: {}, metadata: null,
    updated_by: 'user-123', created_at: '', updated_at: '',
  })
}

/** PATCH a section and return the content passed to updateSectionContent */
/** Plain-object deep merge for test bodies */
function deepMerge(base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(over)) {
    const prev = out[key]
    out[key] = value && typeof value === 'object' && !Array.isArray(value) && prev && typeof prev === 'object'
      ? deepMerge(prev as Record<string, unknown>, value as Record<string, unknown>)
      : value
  }
  return out
}

async function patchAndCapture(section: string, body: unknown) {
  vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
  mockUpdateOk(section)
  const response = await PATCH(makeRequest(body), makeParams(section))
  expect(response.status).toBe(200)
  const [, content] = vi.mocked(updateSectionContent).mock.calls[0]
  return content as Record<string, unknown>
}

describe('PATCH /api/content/[section] Guardrails', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('P0: Auth Guard', () => {
    it('[P0] MUST call requireApiAuth with "admin" before updating', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'hero', content: {}, metadata: null,
        updated_by: 'user-123', created_at: '', updated_at: '',
      })

      await PATCH(makeRequest(createMockHeroContent()), makeParams('hero'))

      expect(requireApiAuth).toHaveBeenCalledWith('admin')
    })

    it('[P0] Unauthenticated request MUST return 401', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(
        NextResponse.json(
          { data: null, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } },
          { status: 401 },
        ),
      )

      const response = await PATCH(makeRequest({}), makeParams('hero'))

      expect(response.status).toBe(401)
      expect(updateSectionContent).not.toHaveBeenCalled()
    })
  })

  describe('P0: Section Validation', () => {
    it('[P0] Invalid section name MUST return 404', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(makeRequest({}), makeParams('navigation'))
      const body = await response.json()

      expect(response.status).toBe(404)
      expect(body.error.code).toBe('NOT_FOUND')
    })

    it('[P0] Garbage section name MUST return 404', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(makeRequest({}), makeParams('nonexistent'))

      expect(response.status).toBe(404)
    })

    it('[P0] Valid section names MUST be accepted: hero, pillars, systems, contact, footer, theme', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'hero', content: {}, metadata: null,
        updated_by: 'user-123', created_at: '', updated_at: '',
      })

      for (const section of ['hero', 'pillars', 'systems', 'contact', 'footer', 'theme']) {
        vi.clearAllMocks()
        vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
        vi.mocked(updateSectionContent).mockResolvedValue({
          id: '1', section_name: section, content: {}, metadata: null,
          updated_by: 'user-123', created_at: '', updated_at: '',
        })

        let body: unknown
        if (section === 'hero') body = createMockHeroContent()
        else if (section === 'pillars') body = { heading: 'Test', items: [{ title: 'A', description: 'B', url: null }] }
        else if (section === 'theme') body = createMockThemeContent()
        else if (section === 'systems') body = { heading: 'Systems', subtitle: 'All systems' }
        else if (section === 'contact') body = {}
        else body = { copyright: 'Test', links: [] }

        const response = await PATCH(makeRequest(body), makeParams(section))
        expect(response.status).toBe(200)
      }
    })
  })

  describe('P1: Validation', () => {
    it('[P1] Invalid body MUST return 400 with VALIDATION_ERROR', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      // Hero requires title, subtitle, description
      const response = await PATCH(makeRequest({ invalid: true }), makeParams('hero'))
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.code).toBe('VALIDATION_ERROR')
    })

    it('[P1] Non-JSON body MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const request = new Request('http://localhost/api/content/hero', {
        method: 'PATCH',
        body: 'not json',
      })

      const response = await PATCH(request, makeParams('hero'))

      expect(response.status).toBe(400)
    })
  })

  describe('P1: XSS Sanitization', () => {
    it('[P1] Script tags MUST be stripped from hero title', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'hero', content: {}, metadata: null,
        updated_by: 'user-123', created_at: '', updated_at: '',
      })

      await PATCH(
        makeRequest({
          title: '<script>alert("xss")</script>Hello',
          subtitle: 'Clean',
          description: '<p>Safe</p>',
        }),
        makeParams('hero'),
      )

      expect(updateSectionContent).toHaveBeenCalledTimes(1)
      const [, content] = vi.mocked(updateSectionContent).mock.calls[0]
      expect(content.title).toBe('Hello')
      expect(content.title).not.toContain('<script>')
    })

    it('[P1] HTML tags MUST be stripped from plain text fields', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'hero', content: {}, metadata: null,
        updated_by: 'user-123', created_at: '', updated_at: '',
      })

      await PATCH(
        makeRequest({
          title: '<b>Bold</b> title',
          subtitle: '<em>Italic</em> sub',
          description: '<p><strong>Safe</strong> one.</p><p>Two</p>',
        }),
        makeParams('hero'),
      )

      const [, content] = vi.mocked(updateSectionContent).mock.calls[0]
      expect(content.title).toBe('Bold title')
      expect(content.subtitle).toBe('Italic sub')
      // Description is plain text on the landing: markup is reduced to its text, blocks spaced
      expect(content.description).toBe('Safe one. Two')
    })
  })

  describe('P1: Landing redesign fields', () => {
    it('[P1] Hero new fields MUST be kept and stripped of HTML', async () => {
      const hero = createMockHeroContent({ statement: '<b>One</b> portal' })
      hero.mine.heading = '<script>x</script>Your systems'
      hero.hub.more = '<b>+{n}</b>'
      hero.actions.talk = '<a href="x">Talk</a> to DxT'
      hero.legend.stale = '<i>Last known status</i>, checked {t} ago'
      const content = await patchAndCapture('hero', hero)

      expect(content.statement).toBe('One portal')
      expect(content.mine).toEqual({ ...hero.mine, heading: 'Your systems' })
      expect(content.legend).toEqual({ ...hero.legend, stale: 'Last known status, checked {t} ago' })
      expect(content.arc).toEqual(hero.arc)
      expect(content.hub).toEqual({ ...hero.hub, more: '+{n}' })
      expect(content.actions).toEqual({ ...hero.actions, talk: 'Talk to DxT' })
    })

    it('[P1] Empty hero headline (statement) MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(makeRequest(createMockHeroContent({ statement: '' })), makeParams('hero'))
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toEqual({ message: 'Headline is required', code: 'VALIDATION_ERROR' })
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it.each([
      ['statement', '<b></b>', 'Headline is required'],
      ['title', '<script>alert(1)</script>', 'Title is required'],
    ])('[P1] Hero %s that is only HTML (%s) MUST return 400, never store an empty field', async (field, value, message) => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(makeRequest(createMockHeroContent({ [field]: value })), makeParams('hero'))
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toEqual({ message, code: 'VALIDATION_ERROR' })
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it('[P1] Pillar title that is only HTML MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest(createMockPillarsContent({ items: [createMockPillarItem({ title: '<i></i>' })] })),
        makeParams('pillars'),
      )

      expect(response.status).toBe(400)
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it('[P1] Pillar category and linkLabel MUST be kept; text stripped; https url kept', async () => {
      const content = await patchAndCapture('pillars', createMockPillarsContent({
        pipelineLabel: '<i>In</i> the pipeline',
        otherHeading: 'Other',
        items: [
          createMockPillarItem({ title: 'A', category: 'dxt_game', linkLabel: '<a href="x">Play</a>', url: 'https://example.com/a' }),
          createMockPillarItem({ title: 'B', category: null }),
        ],
      }))

      expect(content.pipelineLabel).toBe('In the pipeline')
      expect(content.otherHeading).toBe('Other')
      expect(content.items).toEqual([
        expect.objectContaining({ title: 'A', category: 'dxt_game', linkLabel: 'Play', url: 'https://example.com/a' }),
        expect.objectContaining({ title: 'B', category: null }),
      ])
    })

    it.each([
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://example.com/a',
    ])('[P1] Pillar url %s MUST be rejected with 400 (shown inline) and never stored', async (url) => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest(createMockPillarsContent({ items: [createMockPillarItem({ title: 'A', url })] })),
        makeParams('pillars'),
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toBe('Enter a full https:// URL, or leave it empty')
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it('[P1] Two pillars with the same category MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest(createMockPillarsContent({
          items: [
            createMockPillarItem({ title: 'A', category: 'dxt_solutions' }),
            createMockPillarItem({ title: 'B', category: 'dxt_solutions' }),
          ],
        })),
        makeParams('pillars'),
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toEqual({ message: DUPLICATE_PILLAR_CATEGORY_MESSAGE, code: 'VALIDATION_ERROR' })
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it('[P1] Unknown pillar category MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest(createMockPillarsContent({
          items: [{ ...createMockPillarItem(), category: 'other' as never }],
        })),
        makeParams('pillars'),
      )

      expect(response.status).toBe(400)
    })

    it('[P1] Systems copy MUST be stripped of HTML at every depth', async () => {
      const systems = createMockSystemsContent({ signInCta: '<b>Sign in</b> to open', openCta: '<i>Open</i>' })
      systems.status.count.online = '<img src=x onerror=alert(1)>{n} online'
      const content = await patchAndCapture('systems', systems)

      expect(content.signInCta).toBe('Sign in to open')
      expect(content.openCta).toBe('Open')
      expect((content.status as typeof systems.status).count.online).toBe('{n} online')
      expect((content.status as typeof systems.status).online).toBe(systems.status.online)
    })

    it('[P1] Contact copy MUST be stripped and empty placeholders kept empty', async () => {
      const contact = createMockContactContent({ heading: '<h1>Contact</h1> DxT' })
      contact.form.errors.name = '<script>alert(1)</script>Enter your name.'
      const content = await patchAndCapture('contact', contact)

      expect(content.heading).toBe('Contact DxT')
      expect(content.replyTime).toBe('')
      expect(content.privacyUrl).toBe('')
      const form = content.form as typeof contact.form
      expect(form.errors.name).toBe('Enter your name.')
      expect(form.privacyLinkText).toBe('')
      expect(form.sentBody).toBe(contact.form.sentBody)
    })

    it('[P1] Contact privacyUrl MUST keep an https URL', async () => {
      const content = await patchAndCapture('contact', createMockContactContent({ privacyUrl: 'https://dxt.example/privacy' }))

      expect(content.privacyUrl).toBe('https://dxt.example/privacy')
    })

    it.each([
      'javascript:alert(1)',
      'http://dxt.example/privacy',
      'data:text/html,<script>alert(1)</script>',
      '/privacy',
    ])('[P1] Contact privacyUrl %s MUST be rejected with 400', async (privacyUrl) => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(makeRequest(createMockContactContent({ privacyUrl })), makeParams('contact'))

      expect(response.status).toBe(400)
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it('[P1] Footer new fields MUST be kept and stripped of HTML', async () => {
      const footer = createMockFooterContent({ signInHelpLink: '<u>Send us a message</u>', privacyLinkText: '' })
      footer.nav.signIn = '<b>Sign in</b>'
      const content = await patchAndCapture('footer', footer)

      expect(content.signInHelpLink).toBe('Send us a message')
      expect(content.privacyLinkText).toBe('')
      expect(content.nav).toEqual({ ...footer.nav, signIn: 'Sign in' })
      expect(content.descriptor).toBe(footer.descriptor)
      expect(content).toHaveProperty('contact_email', footer.contactEmail)
    })

    it('[P1] Footer links MUST keep https URLs and same-site paths', async () => {
      const content = await patchAndCapture('footer', createMockFooterContent({
        links: [
          { label: 'Privacy', url: '/privacy' },
          { label: 'DxT', url: 'https://dxt.example' },
        ],
      }))

      expect(content.links).toEqual([
        { label: 'Privacy', url: '/privacy' },
        { label: 'DxT', url: 'https://dxt.example' },
      ])
    })

    it('[P1] Footer links MAY be same-site paths with non-ASCII characters or encoded spaces (stored as typed)', async () => {
      const content = await patchAndCapture('footer', createMockFooterContent({
        links: [
          { label: 'นโยบาย', url: ' /นโยบาย ' },
          { label: 'Doc', url: '/docs/a%20b.pdf' },
        ],
      }))

      expect(content.links).toEqual([
        { label: 'นโยบาย', url: '/นโยบาย' },
        { label: 'Doc', url: '/docs/a%20b.pdf' },
      ])
    })

    it.each([
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      '//evil.example',
      '/\\evil.example',
      'http://dxt.example',
      '/\t/evil.example',
      '/\n/evil.example',
      'privacy',
    ])('[P1] Footer link url %j MUST be rejected with 400 (shown inline) and never stored', async (url) => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest(createMockFooterContent({
          links: [
            { label: 'Bad', url },
            { label: 'Privacy', url: '/privacy' },
          ],
        })),
        makeParams('footer'),
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toBe(FOOTER_LINK_URL_MESSAGE)
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it.each([
      ['systems', { heading: '' }],
      ['systems', { status: { online: '  ' } }],
      ['contact', { form: { submit: '' } }],
      ['contact', { form: { errors: { name: '' } } }],
      ['footer', { nav: { signIn: '' } }],
      ['hero', { mine: { heading: '' } }],
      ['hero', { hub: { moreAria: '  ' } }],
      ['hero', { actions: { signIn: '' } }],
      ['hero', { legend: { stale: '' } }],
      ['pillars', { emptyLink: '' }],
    ] as const)('[P1] blank required copy in %s %j MUST be rejected with 400', async (section, blank) => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      const base: Record<string, Record<string, unknown>> = {
        systems: { heading: 'Systems', subtitle: 'Sub' },
        contact: {},
        footer: { copyright: '2026', links: [] },
        hero: { title: 'T', subtitle: 'S', description: 'D' },
        pillars: createMockPillarsContent() as unknown as Record<string, unknown>,
      }
      const merged = deepMerge(base[section], blank)

      const response = await PATCH(makeRequest(merged), makeParams(section))
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.message).toBe(REQUIRED_COPY_MESSAGE)
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it.each([
      ['hero', { title: '   ', subtitle: 'S', description: 'D' }, 'Title is required'],
      ['hero', { title: 'T', subtitle: 'S', description: ' <p> </p> ' }, 'Description is required'],
      ['footer', { copyright: '  ', links: [] }, 'Copyright is required'],
      ['footer', { copyright: '2026', links: [{ label: ' ', url: '/x' }] }, 'Label is required'],
      ['pillars', { items: [{ title: '  ', description: 'D', url: null }] }, 'Title is required'],
    ] as const)('[P1] whitespace-only %s field MUST be rejected with 400 (a stored row must always read back)', async (section, body, message) => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(makeRequest(body), makeParams(section))
      const json = await response.json()

      expect(response.status).toBe(400)
      expect(json.error.message).toBe(message)
      expect(updateSectionContent).not.toHaveBeenCalled()
    })

    it.each([
      ['hero', () => createMockHeroContent(), heroContentSchema],
      ['pillars', () => createMockPillarsContent(), pillarsContentSchema],
      ['systems', () => ({ heading: 'Systems', subtitle: 'Sub' }), systemsContentSchema],
      ['contact', () => ({}), contactContentSchema],
      ['footer', () => createMockFooterContent({ links: [{ label: 'P', url: '/privacy' }] }), footerContentSchema],
    ] as const)('[P1] what %s stores parses with the read schema the landing uses', async (section, body, read) => {
      const content = await patchAndCapture(section, body())

      expect(read.safeParse(content).success).toBe(true)
    })

    it('[P1] Optional facts MAY be blank (reply time, privacy link text, placeholders, link label, pillars heading)', async () => {
      const contact = await patchAndCapture('contact', {
        replyTime: '',
        form: { privacyLinkText: '', namePlaceholder: '', emailPlaceholder: '', messagePlaceholder: '' },
      })
      expect(contact.replyTime).toBe('')
      vi.clearAllMocks()
      const pillars = await patchAndCapture('pillars', createMockPillarsContent({
        heading: '',
        items: [createMockPillarItem({ title: 'A', linkLabel: '' })],
      }))
      expect(pillars.heading).toBe('')
    })

    it('[P1] Footer empty contactEmail MUST be accepted and not stored', async () => {
      const content = await patchAndCapture('footer', { copyright: '2026', contactEmail: '', links: [] })

      expect(content.contact_email).toBeUndefined()
    })
  })

  describe('P1: Footer Reverse Transform', () => {
    it('[P1] contactEmail MUST be stored as contact_email in DB', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'footer', content: {}, metadata: null,
        updated_by: 'user-123', created_at: '', updated_at: '',
      })

      await PATCH(
        makeRequest({
          copyright: '2026 Test',
          contactEmail: 'test@example.com',
          links: [],
        }),
        makeParams('footer'),
      )

      const [, content] = vi.mocked(updateSectionContent).mock.calls[0]
      expect(content).toHaveProperty('contact_email', 'test@example.com')
      expect(content).not.toHaveProperty('contactEmail')
    })
  })

  describe('P1: Theme Validation', () => {
    it('[P1] Valid theme content MUST be accepted', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'theme', content: {}, metadata: null,
        updated_by: 'user-123', created_at: '', updated_at: '',
      })

      const response = await PATCH(
        makeRequest(createMockThemeContent()),
        makeParams('theme'),
      )

      expect(response.status).toBe(200)
      expect(updateSectionContent).toHaveBeenCalledTimes(1)
    })

    it('[P1] Invalid colorScheme MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest({ ...createMockThemeContent(), colorScheme: 'invalid-scheme' }),
        makeParams('theme'),
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.code).toBe('VALIDATION_ERROR')
    })

    it('[P1] Invalid font MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest({ ...createMockThemeContent(), font: 'comic-sans' }),
        makeParams('theme'),
      )

      expect(response.status).toBe(400)
    })

    it('[P1] Invalid logoUrl MUST return 400', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())

      const response = await PATCH(
        makeRequest({ ...createMockThemeContent(), logoUrl: 'not-a-url' }),
        makeParams('theme'),
      )

      expect(response.status).toBe(400)
    })

    it('[P1] Theme fields MUST be sanitized (defense-in-depth)', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'theme', content: {}, metadata: null,
        updated_by: 'user-123', created_at: '', updated_at: '',
      })

      await PATCH(
        makeRequest(createMockThemeContent()),
        makeParams('theme'),
      )

      const [, content] = vi.mocked(updateSectionContent).mock.calls[0]
      expect(content.colorScheme).toBe('dxt-default')
      expect(content.font).toBe('nunito')
    })
  })

  describe('P1: Response Format', () => {
    it('[P1] Success response MUST have { data, error: null } format', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockResolvedValue({
        id: '1', section_name: 'hero',
        content: createMockHeroContent() as unknown as Record<string, unknown>,
        metadata: null, updated_by: 'user-123', created_at: '', updated_at: '',
      })

      const response = await PATCH(makeRequest(createMockHeroContent()), makeParams('hero'))
      const body = await response.json()

      expect(body).toHaveProperty('data')
      expect(body.error).toBeNull()
    })

    it('[P1] Internal error MUST return 500', async () => {
      vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
      vi.mocked(updateSectionContent).mockRejectedValue(new Error('DB error'))

      const response = await PATCH(makeRequest(createMockHeroContent()), makeParams('hero'))

      expect(response.status).toBe(500)
    })
  })
})
