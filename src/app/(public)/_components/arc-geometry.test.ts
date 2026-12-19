import { describe, it, expect } from 'vitest'
import { arcLayout, drawAt, firstStop, labelLayout, nodeFace, rovingTarget, timeAt, type ArcFrame } from './arc-geometry'
import type { ShownStatus } from './system-status'

const desk: ArcFrame = { width: 1440, height: 765, viewportWidth: 1440, viewportHeight: 900 }
const tab: ArcFrame = { width: 820, height: 880, viewportWidth: 820, viewportHeight: 1180 }
const phone: ArcFrame = { width: 390, height: 850, viewportWidth: 390, viewportHeight: 844 }

/** The 15-system seed: TINEDY and ENEOS online, the rest coming soon */
const seed: ShownStatus[] = Array.from({ length: 15 }, (_, i) => (i === 0 || i === 7 ? 'online' : 'coming_soon'))
const many = (n: number): ShownStatus[] => Array.from({ length: n }, (_, i) => (i % 9 === 0 ? 'online' : 'coming_soon'))

describe('timeAt / drawAt', () => {
  it('inverts the draw curve: the start at the delay, the end at delay + duration', () => {
    expect(drawAt(0)).toBe(100)
    expect(drawAt(1)).toBe(1300)
    expect(drawAt(0.5)).toBeGreaterThan(100)
    expect(drawAt(0.5)).toBeLessThan(1300)
  })
  it('is monotonic in progress', () => {
    let last = -1
    for (let p = 0; p <= 1; p += 0.1) {
      const t = timeAt(p, 0.45, 0.3, 16)
      expect(t).toBeGreaterThanOrEqual(last)
      last = t
    }
  })
})

describe('arcLayout: bands', () => {
  it('1280+: a wide arch around the text (comp values at 1440)', () => {
    const L = arcLayout(desk, seed)
    expect(L.phone).toBe(false)
    expect(L.stroke).toBe(30)
    expect(L.radius).toBeCloseTo(662.4, 1)
    expect(L.apex).toBe(48)
    expect(Math.round(L.padTop)).toBe(197)
    expect(Math.round(L.minHeight)).toBe(657)
    // legs run to the hero's bottom edge plus a stroke
    expect(L.d).toMatch(/^M57\.6 795\.0 L57\.6 710\.4 A662\.4 662\.4 0 0 1 1382\.4 710\.4 L1382\.4 795\.0$/)
    // the CSS twin (--E) of the feet below the centre line, and the drawn length foot to foot
    expect(L.legs).toBeCloseTo(795 - 710.4, 1)
    expect(L.length).toBeCloseTo(Math.PI * L.radius + 2 * L.legs, 6)
  })

  it('1280: the H1 clears the shoulders (padTop 215)', () => {
    const L = arcLayout({ width: 1280, height: 772, viewportWidth: 1280, viewportHeight: 900 }, seed)
    expect(Math.round(L.padTop)).toBe(215)
  })

  it('768-1279: a wider arch, legs half a stroke in', () => {
    const L = arcLayout(tab, seed)
    expect(L.phone).toBe(false)
    expect(L.apex).toBe(64)
    expect(L.radius).toBeCloseTo(410 - 8.5, 5)
    expect(Math.round(L.padTop)).toBe(218)
    const at1024 = arcLayout({ width: 1024, height: 800, viewportWidth: 1024, viewportHeight: 768 }, seed)
    expect(at1024.apex).toBe(72)
  })

  it('phones (and short landscape windows below 1280): a crown arc of plain dots', () => {
    const L = arcLayout(phone, seed)
    expect(L.phone).toBe(true)
    expect(L.stroke).toBe(10)
    expect(L.padTop).toBe(96)
    expect(L.minHeight).toBe(0)
    expect(L.dots).toBe(true)
    expect(L.d).toBe('M16 86.0 A420.5 420.5 0 0 1 374 86.0')
    expect(arcLayout({ width: 900, height: 400, viewportWidth: 900, viewportHeight: 400 }, seed).phone).toBe(true)
  })
})

describe('arcLayout: node pitch for 0, 1, 15 and 50 systems', () => {
  it('0 systems: no nodes', () => {
    const L = arcLayout(desk, [])
    expect(L.nodes).toEqual([])
  })

  it('1 system sits at the apex, full size', () => {
    const L = arcLayout(desk, ['online'])
    expect(L.nodes).toHaveLength(1)
    expect(L.nodes[0].x).toBeCloseTo(720, 5)
    expect(L.nodes[0].y).toBeCloseTo(48, 5)
    expect(L.nodes[0].size).toBe(34)
    expect(L.hit).toBe(44)
    expect(L.many).toBe(false)
  })

  it('15 systems: buttons with 44px targets, spread symmetrically over 140 degrees', () => {
    const L = arcLayout(desk, seed)
    expect(L.dots).toBe(false)
    expect(L.hit).toBe(44)
    expect(L.nodes[7].x).toBeCloseTo(720, 5)
    expect(L.nodes[0].x + L.nodes[14].x).toBeCloseTo(1440, 5)
    expect(L.nodes[0].size).toBe(34)
    expect(L.nodes[1].size).toBe(14)
    // each settles as the line reaches it: the left leg first
    expect(L.nodes[0].delay).toBeLessThan(L.nodes[7].delay)
    expect(L.nodes[7].delay).toBeLessThan(L.nodes[14].delay)
  })

  it('50 systems: nodes shrink instead of overlapping; labels only on hover/focus', () => {
    const L = arcLayout(desk, many(50))
    expect(L.many).toBe(true)
    expect(L.k).toBeLessThan(1)
    expect(L.hit).toBeLessThanOrEqual(Math.floor(L.step))
    for (const n of L.nodes) expect(n.size).toBeLessThan(L.step)
  })

  it('50 systems at 820: too crowded for 24px targets, so plain dots', () => {
    expect(arcLayout(tab, many(50)).dots).toBe(true)
  })
})

describe('nodeFace', () => {
  it('draws each status with its own shape', () => {
    const L = arcLayout(desk, seed)
    expect(nodeFace('online', 34, L)).toMatchObject({ width: 34, background: '#ffffff' })
    expect(String(nodeFace('offline', 26, L).background)).toContain('linear-gradient')
    expect(String(nodeFace(null, 22, L).border)).toContain('dashed')
    expect(String(nodeFace('coming_soon', 14, L).border)).toContain('solid')
  })
  it('dots are centred on their point', () => {
    const L = arcLayout(phone, seed)
    expect(nodeFace('online', 18, L).margin).toBe('-9px 0 0 -9px')
  })
})

describe('labelLayout', () => {
  const L = arcLayout(desk, seed)
  it('online nodes show their name; coming-soon nodes only when hot', () => {
    expect(labelLayout(L, 0, { tip: 'TINEDY', desc: 'd', hot: false, status: 'online' }).visible).toBe(true)
    expect(labelLayout(L, 1, { tip: 'SLS, coming soon', desc: 'd', hot: false, status: 'coming_soon' }).visible).toBe(false)
    expect(labelLayout(L, 1, { tip: 'SLS, coming soon', desc: 'd', hot: true, status: 'coming_soon' }).visible).toBe(true)
  })
  it('a hot label at 768+ adds the description; the apex opens below when there is no room above', () => {
    const apex = labelLayout(L, 7, { tip: 'ENEOS', desc: 'Energy monitoring and optimization system', hot: true, status: 'online' })
    expect(apex.showDesc).toBe(true)
    expect(apex.up).toBe(false)
    expect(apex.style).toHaveProperty('top')
  })
  it('edge labels stay inside the hero', () => {
    const s = labelLayout(L, 0, { tip: 'A long system name here', desc: '', hot: true, status: 'coming_soon' })
    expect(String(s.style.transform)).toMatch(/translateX\(calc\(-50% \+ \d+px\)\)/)
  })
  it('phones: no label that would open below to within 12px of the H1', () => {
    const P = arcLayout(phone, seed)
    expect(labelLayout(P, 7, { tip: 'ENEOS', desc: '', hot: false, status: 'online' }).visible).toBe(false)
    expect(labelLayout(P, 0, { tip: 'TINEDY', desc: '', hot: false, status: 'online' }).visible).toBe(true)
  })
})

describe('roving tab stop', () => {
  it('starts on the first online system', () => {
    expect(firstStop(['coming_soon', 'online'])).toBe(1)
    expect(firstStop(['coming_soon'])).toBe(0)
  })
  it('arrows wrap; Home and End jump; other keys do nothing', () => {
    expect(rovingTarget('ArrowRight', 2, 3)).toBe(0)
    expect(rovingTarget('ArrowDown', 0, 3)).toBe(1)
    expect(rovingTarget('ArrowLeft', 0, 3)).toBe(2)
    expect(rovingTarget('ArrowUp', 1, 3)).toBe(0)
    expect(rovingTarget('Home', 2, 3)).toBe(0)
    expect(rovingTarget('End', 0, 3)).toBe(2)
    expect(rovingTarget('Enter', 0, 3)).toBeNull()
  })
})
