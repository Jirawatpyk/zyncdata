import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

import { createClient } from '@/lib/supabase/server'
import { getLandingPageContent } from '@/lib/content/queries'
import {
  HERO_COPY_DEFAULTS,
  PILLARS_COPY_DEFAULTS,
  SYSTEMS_COPY_DEFAULTS,
  FOOTER_COPY_DEFAULTS,
  CONTACT_CONTENT_DEFAULTS,
} from '@/lib/validations/content'

describe('getLandingPageContent', () => {
  const mockSelect = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockSelect.mockResolvedValue({
      data: [
        {
          section_name: 'hero',
          content: {
            title: 'DxT Smart Platform & Solutions',
            subtitle: 'Enterprise Access Management',
            description: 'One portal to access and monitor.',
          },
        },
        {
          section_name: 'pillars',
          content: {
            heading: 'Our Pillars',
            items: [
              {
                title: 'DxT Smart Platform',
                description: 'Integrated ecosystem.',
                url: 'https://ba-sls.eqho.dev/login',
                icon: 'building',
              },
            ],
          },
        },
        {
          section_name: 'systems',
          content: {
            heading: 'Explore',
            subtitle: 'Access all your enterprise AI tools from one place',
          },
        },
        {
          section_name: 'footer',
          content: {
            copyright: '2026 DxT Corporation Co., Ltd.',
            links: [],
          },
        },
      ],
      error: null,
    })
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: mockSelect }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock requires partial type
    } as any)
  })

  it('should query landing_page_content with correct columns', async () => {
    await getLandingPageContent()

    expect(mockSelect).toHaveBeenCalledWith('section_name, content')
  })

  it('should return structured content map with hero, pillars, systems, footer', async () => {
    const result = await getLandingPageContent()

    // Rows saved before the landing redesign have none of the new keys:
    // every new field falls back to the approved design copy.
    expect(result.hero).toEqual({
      title: 'DxT Smart Platform & Solutions',
      subtitle: 'Enterprise Access Management',
      description: 'One portal to access and monitor.',
      ...HERO_COPY_DEFAULTS,
    })
    expect(result.pillars).toEqual({
      heading: 'Our Pillars',
      items: [
        {
          title: 'DxT Smart Platform',
          description: 'Integrated ecosystem.',
          url: 'https://ba-sls.eqho.dev/login',
          icon: 'building',
          category: null,
          linkLabel: '',
        },
      ],
      ...PILLARS_COPY_DEFAULTS,
    })
    expect(result.systems).toEqual({
      ...SYSTEMS_COPY_DEFAULTS,
      heading: 'Explore',
      subtitle: 'Access all your enterprise AI tools from one place',
    })
    expect(result.footer).toEqual({
      copyright: '2026 DxT Corporation Co., Ltd.',
      contactEmail: undefined,
      links: [],
      ...FOOTER_COPY_DEFAULTS,
    })
  })

  it('should return the contact fallback when the contact row is missing', async () => {
    const result = await getLandingPageContent()

    expect(result.contact).toEqual(CONTACT_CONTENT_DEFAULTS)
    expect(result.contact.replyTime).toBe('')
    expect(result.contact.privacyUrl).toBe('')
  })

  it('should parse a stored contact row, filling missing keys and nested groups', async () => {
    const { data } = await mockSelect()
    mockSelect.mockResolvedValue({
      data: [
        ...data,
        {
          section_name: 'contact',
          content: {
            heading: 'Write to us',
            replyTime: '2 business days',
            form: { submit: 'Send', errors: { name: 'Name, please.' } },
          },
        },
      ],
      error: null,
    })

    const result = await getLandingPageContent()

    expect(result.contact.heading).toBe('Write to us')
    expect(result.contact.replyTime).toBe('2 business days')
    expect(result.contact.lead).toBe(CONTACT_CONTENT_DEFAULTS.lead)
    expect(result.contact.form.submit).toBe('Send')
    expect(result.contact.form.nameLabel).toBe(CONTACT_CONTENT_DEFAULTS.form.nameLabel)
    expect(result.contact.form.errors).toEqual({
      ...CONTACT_CONTENT_DEFAULTS.form.errors,
      name: 'Name, please.',
    })
  })

  it('should keep stored redesign keys (pillar category, partial hero groups)', async () => {
    mockSelect.mockResolvedValue({
      data: [
        {
          section_name: 'hero',
          content: {
            title: 'T',
            subtitle: 'S',
            description: 'D',
            statement: 'A stored statement.',
            mine: { heading: 'Mine' },
          },
        },
        {
          section_name: 'pillars',
          content: {
            heading: 'Business lines',
            pipelineLabel: 'Next up',
            items: [
              { title: 'Game', description: 'D', url: null, category: 'dxt_game', linkLabel: 'Play' },
            ],
          },
        },
        { section_name: 'systems', content: { heading: 'Systems', subtitle: 'Sub' } },
        { section_name: 'footer', content: { copyright: '2026', links: [], contact_email: '' } },
      ],
      error: null,
    })

    const result = await getLandingPageContent()

    expect(result.hero.statement).toBe('A stored statement.')
    expect(result.hero.mine).toEqual({ ...HERO_COPY_DEFAULTS.mine, heading: 'Mine' })
    expect(result.pillars.pipelineLabel).toBe('Next up')
    expect(result.pillars.items[0]).toMatchObject({ category: 'dxt_game', linkLabel: 'Play' })
    // An empty stored contact_email means "not set"
    expect(result.footer.contactEmail).toBeUndefined()
  })

  it('should not throw on a stored duplicate pillar category: the first pillar keeps it', async () => {
    mockSelect.mockResolvedValue({
      data: [
        { section_name: 'hero', content: { title: 'T', subtitle: 'S', description: 'D' } },
        {
          section_name: 'pillars',
          content: {
            heading: 'Business lines',
            items: [
              { title: 'Game', description: 'D', url: null, category: 'dxt_game' },
              { title: 'Arcade', description: 'D', url: null, category: 'dxt_game' },
            ],
          },
        },
        { section_name: 'systems', content: { heading: 'Systems', subtitle: 'Sub' } },
        { section_name: 'footer', content: { copyright: '2026', links: [] } },
      ],
      error: null,
    })

    const result = await getLandingPageContent()

    expect(result.pillars.items.map((item) => [item.title, item.category])).toEqual([
      ['Game', 'dxt_game'],
      ['Arcade', null],
    ])
  })

  it('should throw on Supabase error', async () => {
    mockSelect.mockResolvedValue({
      data: null,
      error: { message: 'Query failed' },
    })

    await expect(getLandingPageContent()).rejects.toThrow()
  })

  it('should throw on invalid content shape (Zod validation)', async () => {
    mockSelect.mockResolvedValue({
      data: [
        {
          section_name: 'hero',
          content: { title: 'DxT' },
        },
        {
          section_name: 'pillars',
          content: {
            heading: 'Pillars',
            items: [
              { title: 'P1', description: 'D1', url: 'https://example.com', icon: 'building' },
            ],
          },
        },
        {
          section_name: 'systems',
          content: { heading: 'Systems', subtitle: 'Subtitle' },
        },
        {
          section_name: 'footer',
          content: {
            copyright: '2026',
            contact_email: 'support@dxt-ai.com',
            links: [],
          },
        },
      ],
      error: null,
    })

    await expect(getLandingPageContent()).rejects.toThrow()
  })

  it('should return fallback pillars when pillars section missing from DB', async () => {
    mockSelect.mockResolvedValue({
      data: [
        {
          section_name: 'hero',
          content: {
            title: 'DxT Smart Platform & Solutions',
            subtitle: 'Enterprise Access Management',
            description: 'One portal to access and monitor.',
          },
        },
        {
          section_name: 'systems',
          content: {
            heading: 'Explore',
            subtitle: 'Access all your enterprise AI tools from one place',
          },
        },
        {
          section_name: 'footer',
          content: {
            copyright: '2026 DxT Corporation Co., Ltd.',
            links: [],
          },
        },
      ],
      error: null,
    })

    const result = await getLandingPageContent()

    expect(result.pillars).toEqual({ heading: 'Our Pillars', items: [], ...PILLARS_COPY_DEFAULTS })
  })
})
