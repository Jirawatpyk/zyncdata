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
  FOOTER_LINK_URL_MESSAGE,
  REQUIRED_COPY_MESSAGE,
  heroInputSchema,
  systemsInputSchema,
  contactInputSchema,
  dropBlankStrings,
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

  it('keeps stored values; a blank required string reads as its default (never an empty label)', () => {
    const result = heroContentSchema.parse({ ...OLD_HERO, legend: { liveNone: '' }, mine: { heading: 'Mine', all: '  ' } })

    expect(result.legend.liveNone).toBe(HERO_COPY_DEFAULTS.legend.liveNone)
    expect(result.mine.heading).toBe('Mine')
    expect(result.mine.all).toBe(HERO_COPY_DEFAULTS.mine.all)
  })

  it('still requires the existing fields', () => {
    expect(heroContentSchema.safeParse({ title: 'Only title' }).success).toBe(false)
  })

  it('leaves no-default fields as stored (a legacy whitespace title still reads)', () => {
    expect(heroContentSchema.parse({ ...OLD_HERO, title: '  ' }).title).toBe('  ')
    expect(heroInputSchema.safeParse({ ...OLD_HERO, title: '  ' }).success).toBe(false)
  })

  it('reads a blank stored headline as the default H1', () => {
    expect(heroContentSchema.parse({ ...OLD_HERO, statement: '' }).statement).toBe(HERO_COPY_DEFAULTS.statement)
  })
  it('reads a row saved before the hub (legend without stale, no hub group) with their defaults', () => {
    const stored = {
      ...OLD_HERO,
      legend: { total: '{total} {systems}:', lastCheck: 'checked {t} ago', liveNone: 'Soon.' },
      arc: { label: 'Systems.', focusText: '{desc}.' },
    }
    const result = heroContentSchema.parse(stored)

    expect(result.legend).toEqual({ ...stored.legend, stale: 'Last known status, checked {t} ago' })
    expect(result.hub).toEqual({ more: '+{n}', moreAria: '{n} more systems. Show the Systems list.' })
    expect(result.arc).toEqual(stored.arc)
  })

  it('keeps edited hub and stale copy; blank reads as the default', () => {
    const result = heroContentSchema.parse({ ...OLD_HERO, legend: { stale: 'Checked {t} ago' }, hub: { more: 'and {n}', moreAria: ' ' } })

    expect(result.legend.stale).toBe('Checked {t} ago')
    expect(result.hub.more).toBe('and {n}')
    expect(result.hub.moreAria).toBe(HERO_COPY_DEFAULTS.hub.moreAria)
  })

  it('reads a row saved before the hero actions with their defaults', () => {
    expect(heroContentSchema.parse(OLD_HERO).actions).toEqual({
      signIn: 'Sign in',
      talk: 'Talk to DxT',
      mySystems: 'Your systems',
    })
  })

  it('keeps edited action labels; blank reads as the default', () => {
    const result = heroContentSchema.parse({ ...OLD_HERO, actions: { signIn: 'Log in', talk: '  ' } })

    expect(result.actions).toEqual({ signIn: 'Log in', talk: 'Talk to DxT', mySystems: 'Your systems' })
  })
})

describe('heroInputSchema (editor and PATCH)', () => {
  it('rejects an empty headline (the landing H1)', () => {
    const result = heroInputSchema.safeParse({ ...OLD_HERO, statement: '' })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]).toMatchObject({ message: 'Headline is required', path: ['statement'] })
  })

  it('rejects blank required copy, inline at its path', () => {
    const result = heroInputSchema.safeParse({ ...OLD_HERO, mine: { heading: ' ' } })

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]).toMatchObject({ message: REQUIRED_COPY_MESSAGE, path: ['mine', 'heading'] })
  })

  it('still fills missing keys with the defaults', () => {
    expect(heroInputSchema.parse(OLD_HERO)).toEqual({ ...OLD_HERO, ...HERO_COPY_DEFAULTS })
  })
})

describe('input schemas: required copy vs optional facts', () => {
  it('systems: every string is required, heading included', () => {
    expect(systemsInputSchema.safeParse({ ...OLD_SYSTEMS, heading: '' }).success).toBe(false)
    expect(systemsInputSchema.safeParse({ ...OLD_SYSTEMS, status: { count: { soon: '' } } }).success).toBe(false)
    expect(systemsInputSchema.safeParse(OLD_SYSTEMS).success).toBe(true)
  })

  it('contact: blank errors, labels and buttons are rejected; the facts and placeholders may be blank', () => {
    for (const blank of [
      { heading: '' },
      { form: { submit: '' } },
      { form: { nameLabel: '' } },
      { form: { errors: { name: '' } } },
    ]) {
      expect(contactInputSchema.safeParse(blank).success).toBe(false)
    }
    const facts = contactInputSchema.parse({
      replyTime: '',
      privacyUrl: '',
      form: { privacyLinkText: '', namePlaceholder: '', emailPlaceholder: '', messagePlaceholder: '' },
    })
    expect(facts.replyTime).toBe('')
    expect(facts.form.privacyLinkText).toBe('')
  })

  it('footer: blank nav and help copy rejected; privacyLinkText may be blank; link URLs follow the link rule', () => {
    expect(footerInputSchema.safeParse({ ...OLD_FOOTER, nav: { contact: '' } }).success).toBe(false)
    expect(footerInputSchema.safeParse({ ...OLD_FOOTER, signInHelpLink: '' }).success).toBe(false)
    expect(footerInputSchema.parse({ ...OLD_FOOTER, privacyLinkText: '' }).privacyLinkText).toBe('')
    for (const url of ['http://x.example', 'privacy', '//evil.example', '/\t/evil.example', 'javascript:alert(1)']) {
      const result = footerInputSchema.safeParse({ ...OLD_FOOTER, links: [{ label: 'L', url }] })
      expect(result.success, url).toBe(false)
      expect(result.error?.issues[0]).toMatchObject({ message: FOOTER_LINK_URL_MESSAGE, path: ['links', 0, 'url'] })
    }
    for (const url of ['https://x.example/privacy', '/privacy', '/นโยบาย', '/docs/a%20b.pdf']) {
      expect(footerInputSchema.safeParse({ ...OLD_FOOTER, links: [{ label: 'L', url }] }).success, url).toBe(true)
    }
  })

  it('pillars: the URL must be https (or null), linkLabel and heading may be blank, copy may not', () => {
    const item = (url: string | null) => ({ ...OLD_PILLAR, url })
    expect(pillarsInputSchema.safeParse({ heading: '', items: [item(null)] }).success).toBe(true)
    expect(pillarsInputSchema.safeParse({ heading: '', items: [item('https://dxt.example')] }).success).toBe(true)
    const http = pillarsInputSchema.safeParse({ heading: '', items: [item('http://dxt.example')] })
    expect(http.success).toBe(false)
    expect(http.error?.issues[0]).toMatchObject({ path: ['items', 0, 'url'], message: 'Enter a full https:// URL, or leave it empty' })
    expect(pillarsInputSchema.safeParse({ heading: '', items: [item(null)], visit: '' }).success).toBe(false)
  })

  it('the seeded content passes every input schema (an unchanged Save never fails)', () => {
    // The harness and seed copy equal the defaults; a parse of {} yields them
    expect(systemsInputSchema.safeParse({ ...OLD_SYSTEMS, ...SYSTEMS_COPY_DEFAULTS }).success).toBe(true)
    expect(contactInputSchema.safeParse(CONTACT_CONTENT_DEFAULTS).success).toBe(true)
    expect(footerInputSchema.safeParse({ ...OLD_FOOTER, ...FOOTER_COPY_DEFAULTS }).success).toBe(true)
  })
})

describe('dropBlankStrings', () => {
  it('drops blank string properties deep in objects and arrays of objects, keeping everything else', () => {
    expect(
      dropBlankStrings({ a: '', b: ' x ', c: { d: '  ', e: 0, f: null }, g: [{ h: '' , i: 'y' }], j: ['', 'k'] }),
    ).toEqual({ b: ' x ', c: { e: 0, f: null }, g: [{ i: 'y' }], j: ['', 'k'] })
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

  it('openCta (the featured card action): an old row reads the default, an edited one keeps its value', () => {
    expect(systemsContentSchema.parse(OLD_SYSTEMS).openCta).toBe('Open')
    expect(systemsContentSchema.parse({ ...OLD_SYSTEMS, openCta: 'Launch' }).openCta).toBe('Launch')
  })

  it('openCta: a blank value is rejected on input', () => {
    expect(systemsInputSchema.safeParse({ ...OLD_SYSTEMS, ...SYSTEMS_COPY_DEFAULTS, openCta: '  ' }).success).toBe(false)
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
    expect(PILLARS_FALLBACK).toEqual({ heading: '', items: [], ...PILLARS_COPY_DEFAULTS })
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
