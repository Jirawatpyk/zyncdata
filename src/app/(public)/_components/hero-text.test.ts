import { describe, it, expect } from 'vitest'
import { heroContentSchema, systemsContentSchema } from '@/lib/validations/content'
import { heroLegend, heroWords } from './hero-text'
import type { ShownStatus } from './system-status'

const hero = heroContentSchema.parse({ title: 't', subtitle: 's', description: 'd' })
const systems = systemsContentSchema.parse({ heading: 'Systems', subtitle: 's' })
const copy = { legend: hero.legend, status: systems.status }

describe('heroWords', () => {
  it('splits the statement into words with their spaces, 40ms apart from 150ms', () => {
    const w = heroWords('One portal to access and monitor all DxT systems.')
    expect(w.map((x) => x.w + x.sp).join('')).toBe('One portal to access and monitor all DxT systems.')
    expect(w).toHaveLength(9)
    expect(w[0].delay).toBe(150)
    expect(w[1].delay).toBe(190)
    expect(w[8].sp).toBe('')
    // punctuation rides with its word
    expect(w[8].w).toBe('systems.')
  })
  it('keeps the whole reveal under 600ms for long statements', () => {
    const w = heroWords(Array.from({ length: 30 }, (_, i) => `w${i}`).join(' '))
    expect(w[w.length - 1].delay).toBeLessThanOrEqual(470)
  })
  it('handles an empty statement', () => {
    expect(heroWords('')).toEqual([])
  })
})

describe('heroLegend', () => {
  const seed: ShownStatus[] = ['online', 'coming_soon', 'coming_soon', 'online', null, 'offline']

  it('no systems: says so', () => {
    expect(heroLegend([], copy, null)).toEqual([
      { kind: 'text', text: 'Systems are being added to the portal.', mark: null, sep: '', lead: false },
    ])
  })

  it('no total: online leads, then each other state present (offline, unknown, coming soon) with marks, then the last check', () => {
    const items = heroLegend(seed, copy, { at: '2026-12-19T10:00:00Z', text: 'last check 2 min ago' })
    expect(items.map((g) => g.text)).toEqual(['2 online', '1 offline', '1 status unknown', '2 coming soon', 'last check 2 min ago'])
    expect(items.map((g) => (g.kind === 'text' ? g.mark : 'rule'))).toEqual(['online', 'offline', 'unknown', 'soon', 'rule'])
    // only the online count is full weight; the rest is quiet
    expect(items.map((g) => g.kind === 'text' && g.lead)).toEqual([true, false, false, false, false])
    // screen-reader punctuation between the counts
    expect(items.slice(0, 4).map((g) => (g.kind === 'text' ? g.sep : ''))).toEqual([', ', ', ', ', ', '. '])
    // too long for one line at 640-799: the rule is dropped there
    const last = items[items.length - 1]
    expect(last.kind === 'lastCheck' && last.narrow).toBe(true)
  })

  it('production today: "8 online" leads, offline follows quietly; no "systems:" and no colon', () => {
    const prod: ShownStatus[] = [...Array<ShownStatus>(8).fill('online'), ...Array<ShownStatus>(4).fill('offline')]
    const items = heroLegend(prod, copy, null)
    expect(items.map((g) => g.text)).toEqual(['8 online', '4 offline'])
    expect(items.map((g) => g.text).join(' ')).not.toMatch(/systems|:/)
  })

  it('none online: no group leads (offline never leads loudly)', () => {
    const items = heroLegend(['offline', 'offline', null], copy, null)
    expect(items.map((g) => g.text)).toEqual(['2 offline', '1 status unknown'])
    expect(items.every((g) => g.kind === 'text' && !g.lead)).toBe(true)
  })

  it('one system; no check time: no last-check item', () => {
    const items = heroLegend(['online'], copy, null)
    expect(items.map((g) => g.text)).toEqual(['1 online'])
  })
})
