import { describe, expect, it } from 'vitest'
import { pillarsContentSchema, systemsContentSchema } from '@/lib/validations/content'
import { groupSystemRows, pillarLinkText, rowMeta, rowSlug, rowSlugs, splitFeatured, type RowSystem } from './rows'

const pillars = pillarsContentSchema.parse({
  heading: 'Our Pillars',
  items: [
    { title: 'Platform', description: 'd', url: null, category: 'dxt_smart_platform' },
    { title: 'Solutions', description: 'd', url: null, category: 'dxt_solutions' },
    { title: 'AI', description: 'd', url: null, category: null },
  ],
}).items
const copy = systemsContentSchema.parse({ heading: 'S', subtitle: 's' }).status

type S = RowSystem & { name: string }
const s = (name: string, category: string | null, status: RowSystem['status']): S => ({ name, category, status })

describe('groupSystemRows', () => {
  const systems = [
    s('soon-a', 'dxt_smart_platform', 'coming_soon'),
    s('unk', 'dxt_smart_platform', null),
    s('off', 'dxt_smart_platform', 'offline'),
    s('on', 'dxt_smart_platform', 'online'),
    s('on2', 'dxt_smart_platform', 'online'),
    s('sol', 'dxt_solutions', 'online'),
    s('game', 'dxt_game', 'online'),
    s('none', null, 'coming_soon'),
    s('other', 'other', 'offline'),
  ]

  it('one row per pillar in order, then the catch-all for null, other and unmapped categories', () => {
    const rows = groupSystemRows(pillars, systems, 'Other')
    expect(rows.map((r) => r.title)).toEqual(['Platform', 'Solutions', 'AI', 'Other'])
    expect(rows[3].pillar).toBeNull()
    expect(rows[3].cards.map((x) => x.name)).toEqual(['game', 'other'])
    expect(rows[3].soon.map((x) => x.name)).toEqual(['none'])
  })

  it('cards online, offline, unknown (stable within a status); chips keep display order', () => {
    const [platform] = groupSystemRows(pillars, systems, 'Other')
    expect(platform.cards.map((x) => x.name)).toEqual(['on', 'on2', 'off', 'unk'])
    expect(platform.soon.map((x) => x.name)).toEqual(['soon-a'])
    expect(platform.total).toBe(5)
  })

  it('a pillar without a category gets no systems; every system lands exactly once', () => {
    const rows = groupSystemRows(pillars, systems, 'Other')
    expect(rows[2].total).toBe(0)
    expect(rows.reduce((n, r) => n + r.total, 0)).toBe(systems.length)
  })

  it('only a pillar with category null is a business-line row (no systems slot)', () => {
    const rows = groupSystemRows(pillars, systems, 'Other')
    expect(rows.map((r) => r.businessLine)).toEqual([false, false, true, false])
    // a categorised pillar with no systems is still a systems row (it gets the empty slot)
    expect(groupSystemRows(pillars, [], 'Other').map((r) => r.businessLine)).toEqual([false, false, true])
  })

  it('no catch-all row when nothing is left over', () => {
    const rows = groupSystemRows(pillars, systems.slice(0, 6), 'Other')
    expect(rows.map((r) => r.title)).toEqual(['Platform', 'Solutions', 'AI'])
  })
})

describe('rowMeta', () => {
  it('total plus non-zero counts', () => {
    const [platform] = groupSystemRows(pillars, [s('a', 'dxt_smart_platform', 'online'), s('b', 'dxt_smart_platform', null), s('c', 'dxt_smart_platform', 'coming_soon')], 'O')
    expect(rowMeta(platform, copy)).toBe('3 systems, 1 online, 1 status unknown')
  })

  it('all coming soon, singular', () => {
    const [platform] = groupSystemRows(pillars, [s('a', 'dxt_smart_platform', 'coming_soon')], 'O')
    expect(rowMeta(platform, copy)).toBe('1 system, all coming soon')
  })

  it('empty row: no meta', () => {
    expect(rowMeta(groupSystemRows(pillars, [], 'O')[0], copy)).toBe('')
  })
})

describe('rowSlug and pillarLinkText', () => {
  it('slugs ASCII titles and falls back to the position', () => {
    expect(rowSlug('DxT AI & Data Management', 0)).toBe('dxt-ai-data-management')
    expect(rowSlug('ระบบ', 2)).toBe('3')
  })

  it('rowSlugs: unique ids when titles slug the same (first keeps the plain slug)', () => {
    const rows = (...titles: string[]) => rowSlugs(titles.map((title) => ({ title })))
    expect(rows('DxT Game', 'DxT Game')).toEqual(['dxt-game', 'dxt-game-2'])
    // mixed-script titles share their ASCII part; a pillar titled like the catch-all heading
    expect(rows('DxT ระบบ', 'DxT งาน', 'Other', 'Other')).toEqual(['dxt', 'dxt-2', 'other', 'other-4'])
    // a suffixed slug that is itself taken, and the numeric fallback against a numeric title
    expect(rows('dxt', 'dxt-2', 'dxt')).toEqual(['dxt', 'dxt-2', 'dxt-3'])
    expect(rows('dxt', 'dxt-2', 'dxt-3', 'dxt')).toEqual(['dxt', 'dxt-2', 'dxt-3', 'dxt-4'])
    expect(rows('x', 'dxt-2', 'dxt', 'dxt')).toEqual(['x', 'dxt-2', 'dxt', 'dxt-4'])
    expect(rows('dxt-2', 'dxt', 'dxt')).toEqual(['dxt-2', 'dxt', 'dxt-3'])
    expect(rows('dxt-3', 'dxt-3', 'dxt', 'dxt')).toEqual(['dxt-3', 'dxt-3-2', 'dxt', 'dxt-4'])
    expect(rows('2', 'ระบบ')).toEqual(['2', '2-2'])
    const many = rows('A', 'A', 'a-2', 'A')
    expect(new Set(many).size).toBe(many.length)
  })

  it('uses linkLabel, else Visit {domain}', () => {
    expect(pillarLinkText('https://www.dxt-ai.com/', '', 'Visit {domain}')).toBe('Visit dxt-ai.com')
    expect(pillarLinkText('https://ba-sls.eqho.dev/login?x=1', '', 'Visit {domain}')).toBe('Visit ba-sls.eqho.dev')
    expect(pillarLinkText('https://x.dev/', 'Sign in at x.dev', 'Visit {domain}')).toBe('Sign in at x.dev')
  })
})

describe('splitFeatured', () => {
  const c = (id: string, status: RowSystem['status']) => ({ id, status, category: 'x' })

  it('the first card features when it is online; the rest keep their order', () => {
    const cards = [c('a', 'online'), c('b', 'online'), c('c', 'offline'), c('d', null)]
    const { featured, rest } = splitFeatured(cards)
    expect(featured?.id).toBe('a')
    expect(rest.map((s) => s.id)).toEqual(['b', 'c', 'd'])
  })

  it('one online card: it features and nothing is left', () => {
    const { featured, rest } = splitFeatured([c('a', 'online')])
    expect(featured?.id).toBe('a')
    expect(rest).toEqual([])
  })

  it('all offline: no featured card, every card stays compact', () => {
    const cards = [c('a', 'offline'), c('b', 'offline')]
    const { featured, rest } = splitFeatured(cards)
    expect(featured).toBeNull()
    expect(rest.map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('status unknown first: never featured (only exactly online)', () => {
    const { featured, rest } = splitFeatured([c('a', null), c('b', 'offline')])
    expect(featured).toBeNull()
    expect(rest).toHaveLength(2)
  })

  it('no cards: no featured card, nothing left', () => {
    expect(splitFeatured([])).toEqual({ featured: null, rest: [] })
  })

  it('works on the grouped rows (online first, then display order)', () => {
    const rows = groupSystemRows(
      pillars,
      [s('off', 'dxt_smart_platform', 'offline'), s('on1', 'dxt_smart_platform', 'online'), s('on2', 'dxt_smart_platform', 'online')],
      'Other',
    )
    expect(splitFeatured(rows[0].cards).featured?.name).toBe('on1')
  })
})
