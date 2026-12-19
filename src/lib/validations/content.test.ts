import { describe, it, expect } from 'vitest'
import {
  heroContentSchema,
  pillarsContentSchema,
  pillarsInputSchema,
  pillarItemSchema,
  systemsContentSchema,
  contactContentSchema,
  footerContentSchema,
  footerInputSchema,
  HERO_COPY_DEFAULTS,
  PILLARS_COPY_DEFAULTS,
  SYSTEMS_COPY_DEFAULTS,
  CONTACT_CONTENT_DEFAULTS,
  FOOTER_COPY_DEFAULTS,
  PILLARS_FALLBACK,
  CONTACT_FALLBACK,
  DUPLICATE_PILLAR_CATEGORY_MESSAGE,
} from './content'

// Rows as stored before the landing redesign (no new keys)
const OLD_HERO = { title: 'DxT', subtitle: 'Enterprise Access Management', description: 'One portal.' }
const OLD_PILLAR = { title: 'DxT Game', description: 'Games.', url: null, icon: 'gamepad' }
const OLD_SYSTEMS = { heading: 'Explore', subtitle: 'Access all your tools' }
const OLD_FOOTER = { copyright: '2026 DxT', links: [] }

describe('heroContentSchema', () => {
  it('parses an old row and fills every new field with the design copy', () => {
    expect(heroContentSchema.parse(OLD_HERO)).toEqual({ ...OLD_HERO, ...HERO_COPY_DEFAULTS })
  })

  it('fills missing keys inside a partially stored group', () => {
    const result = heroContentSchema.parse({ ...OLD_HERO, legend: { total: '{total} items:' } })

    expect(result.legend).toEqual({ ...HERO_COPY_DEFAULTS.legend, total: '{total} items:' })
  })

  it('keeps stored values, including empty strings', () => {
    const result = heroContentSchema.parse({ ...OLD_HERO, legend: { liveNone: '' }, mine: { heading: 'Mine' } })

    expect(result.legend.liveNone).toBe('')
    expect(result.mine.heading).toBe('Mine')
  })

  it('still requires the existing fields', () => {
    expect(heroContentSchema.safeParse({ title: 'Only title' }).success).toBe(false)
  })

  it('rejects an empty headline (the landing H1)', () => {
    const result = heroContentSchema.safeParse({ ...OLD_HERO, statement: '' })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]).toMatchObject({ message: 'Headline is required', path: ['statement'] })
  })
})

describe('pillarsContentSchema', () => {
  it('parses an old row: section copy defaults, category null, linkLabel empty', () => {
    const result = pillarsContentSchema.parse({ heading: 'Our Pillars', items: [OLD_PILLAR] })

    expect(result).toEqual({
      heading: 'Our Pillars',
      items: [{ ...OLD_PILLAR, category: null, linkLabel: '' }],
      ...PILLARS_COPY_DEFAULTS,
    })
  })

  it('accepts every system category and null', () => {
    const items = [
      { ...OLD_PILLAR, title: 'A', category: 'dxt_smart_platform' },
      { ...OLD_PILLAR, title: 'B', category: 'dxt_solutions' },
      { ...OLD_PILLAR, title: 'C', category: 'dxt_game' },
      { ...OLD_PILLAR, title: 'D', category: null },
      { ...OLD_PILLAR, title: 'E', category: null },
    ]

    const result = pillarsContentSchema.parse({ heading: 'H', items })

    expect(result.items.map((item) => item.category)).toEqual([
      'dxt_smart_platform', 'dxt_solutions', 'dxt_game', null, null,
    ])
  })

  it('rejects a category that is not a system category', () => {
    expect(pillarItemSchema.safeParse({ ...OLD_PILLAR, category: 'other' }).success).toBe(false)
  })

  it('rejects two pillars with the same category on write, flagging the second one', () => {
    const result = pillarsInputSchema.safeParse({
      heading: 'H',
      items: [
        { ...OLD_PILLAR, title: 'A', category: 'dxt_game' },
        { ...OLD_PILLAR, title: 'B', category: 'dxt_solutions' },
        { ...OLD_PILLAR, title: 'C', category: 'dxt_game' },
      ],
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues).toHaveLength(1)
    expect(result.error?.issues[0]).toMatchObject({
      message: DUPLICATE_PILLAR_CATEGORY_MESSAGE,
      path: ['items', 2, 'category'],
    })
  })

  it('reads a stored duplicate category without throwing: the first pillar keeps it', () => {
    const result = pillarsContentSchema.parse({
      heading: 'H',
      items: [
        { ...OLD_PILLAR, title: 'A', category: 'dxt_game' },
        { ...OLD_PILLAR, title: 'B', category: 'dxt_solutions' },
        { ...OLD_PILLAR, title: 'C', category: 'dxt_game' },
      ],
    })

    expect(result.items.map((item) => [item.title, item.category])).toEqual([
      ['A', 'dxt_game'], ['B', 'dxt_solutions'], ['C', null],
    ])
  })

  it('accepts distinct categories on write', () => {
    const result = pillarsInputSchema.safeParse({
      heading: 'H',
      items: [
        { ...OLD_PILLAR, title: 'A', category: 'dxt_game' },
        { ...OLD_PILLAR, title: 'B', category: null },
        { ...OLD_PILLAR, title: 'C', category: null },
      ],
    })

    expect(result.success).toBe(true)
  })

  it('still requires at least one item', () => {
    expect(pillarsContentSchema.safeParse({ heading: 'H', items: [] }).success).toBe(false)
    expect(pillarsInputSchema.safeParse({ heading: 'H', items: [] }).success).toBe(false)
  })
})

describe('systemsContentSchema', () => {
  it('parses an old row and keeps its heading and subtitle', () => {
    expect(systemsContentSchema.parse(OLD_SYSTEMS)).toEqual({ ...SYSTEMS_COPY_DEFAULTS, ...OLD_SYSTEMS })
  })

  it('fills nested status groups from a partial row', () => {
    const result = systemsContentSchema.parse({ ...OLD_SYSTEMS, status: { online: 'Up', count: { soon: '{n} soon' } } })

    expect(result.status.online).toBe('Up')
    expect(result.status.offline).toBe(SYSTEMS_COPY_DEFAULTS.status.offline)
    expect(result.status.count).toEqual({ ...SYSTEMS_COPY_DEFAULTS.status.count, soon: '{n} soon' })
  })
})

describe('contactContentSchema', () => {
  it('parses an empty object to the full defaults', () => {
    expect(contactContentSchema.parse({})).toEqual(CONTACT_CONTENT_DEFAULTS)
  })

  it('seeds the facts DxT has not supplied as empty strings', () => {
    const result = contactContentSchema.parse({})

    expect(result.replyTime).toBe('')
    expect(result.privacyUrl).toBe('')
    expect(result.form.privacyLinkText).toBe('')
  })

  it('keeps the {replyTime} token where the design had the reply-time placeholder', () => {
    const { form } = contactContentSchema.parse({})

    expect(form.replyNote).toContain('{replyTime}')
    expect(form.sentBody).toContain('{replyTime}')
    expect(form.sentBodyNoEmail).toContain('{replyTime}')
  })

  it('accepts an https privacy URL', () => {
    expect(contactContentSchema.parse({ privacyUrl: 'https://dxt.example/privacy' }).privacyUrl).toBe(
      'https://dxt.example/privacy',
    )
  })

  it.each(['http://dxt.example/privacy', 'javascript:alert(1)', 'not a url', '/privacy'])(
    'rejects privacy URL %s',
    (privacyUrl) => {
      expect(contactContentSchema.safeParse({ privacyUrl }).success).toBe(false)
    },
  )

  it('fills missing error messages inside a partial form group', () => {
    const result = contactContentSchema.parse({ form: { errors: { name: 'Name?' } } })

    expect(result.form.errors).toEqual({ ...CONTACT_CONTENT_DEFAULTS.form.errors, name: 'Name?' })
    expect(result.form.submit).toBe(CONTACT_CONTENT_DEFAULTS.form.submit)
  })
})

describe('footerContentSchema (DB shape)', () => {
  it('parses an old row and transforms contact_email to contactEmail', () => {
    expect(footerContentSchema.parse({ ...OLD_FOOTER, contact_email: 'hello@dxt.example' })).toEqual({
      ...OLD_FOOTER,
      ...FOOTER_COPY_DEFAULTS,
      contactEmail: 'hello@dxt.example',
    })
  })

  it('treats a missing or empty contact_email as not set', () => {
    expect(footerContentSchema.parse(OLD_FOOTER).contactEmail).toBeUndefined()
    expect(footerContentSchema.parse({ ...OLD_FOOTER, contact_email: '' }).contactEmail).toBeUndefined()
  })

  it('rejects an invalid contact_email', () => {
    expect(footerContentSchema.safeParse({ ...OLD_FOOTER, contact_email: 'nope' }).success).toBe(false)
  })
})

describe('footerInputSchema (camelCase shape)', () => {
  it('accepts the transformed footer content unchanged', () => {
    const content = footerContentSchema.parse({ ...OLD_FOOTER, contact_email: 'hello@dxt.example' })

    expect(footerInputSchema.parse(content)).toEqual(content)
  })

  it('accepts an empty contactEmail and rejects an invalid one', () => {
    expect(footerInputSchema.safeParse({ ...OLD_FOOTER, contactEmail: '' }).success).toBe(true)
    expect(footerInputSchema.safeParse({ ...OLD_FOOTER, contactEmail: 'nope' }).success).toBe(false)
  })

  it('fills the new footer copy', () => {
    expect(footerInputSchema.parse(OLD_FOOTER)).toEqual({ ...OLD_FOOTER, ...FOOTER_COPY_DEFAULTS })
  })
})

describe('fallbacks', () => {
  it('PILLARS_FALLBACK has no items and the default section copy', () => {
    expect(PILLARS_FALLBACK).toEqual({ heading: 'Our Pillars', items: [], ...PILLARS_COPY_DEFAULTS })
  })

  it('CONTACT_FALLBACK equals the contact defaults', () => {
    expect(CONTACT_FALLBACK).toEqual(CONTACT_CONTENT_DEFAULTS)
  })
})

describe('copy defaults', () => {
  it('contain no [BRACKETED] placeholders from the design', () => {
    const all = JSON.stringify([
      HERO_COPY_DEFAULTS, PILLARS_COPY_DEFAULTS, SYSTEMS_COPY_DEFAULTS, CONTACT_CONTENT_DEFAULTS, FOOTER_COPY_DEFAULTS,
    ])

    expect(all).not.toMatch(/\[[A-Z ]+\]/)
  })
})
