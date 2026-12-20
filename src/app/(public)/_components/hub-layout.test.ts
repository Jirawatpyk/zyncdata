import { describe, it, expect } from 'vitest'
import {
  FAN_ASPECT,
  FAN_CORE_Y,
  FAN_VIEW_H,
  FAN_VIEW_W,
  RING_VIEW,
  fanAngle,
  hubLayout,
  hubOrder,
  rovingTarget,
  trimBeam,
  type HubLayout,
  type HubPoint,
} from './hub-layout'
import type { ShownStatus } from './system-status'

type Sys = { id: string; status: ShownStatus }

const make = (n: number, status: (i: number) => ShownStatus = () => 'online'): Sys[] =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, status: status(i) }))

/** Production today, in display order: 8 online, 4 offline */
const PROD: Sys[] = (
  [
    ['TINEDY', 'online'],
    ['SLS', 'online'],
    ['ELAS', 'offline'],
    ['QERP', 'online'],
    ['Project V', 'online'],
    ['Bangkok Air', 'offline'],
    ['ENEOS Industrial', 'online'],
    ['ENEOS', 'online'],
    ['rws', 'offline'],
    ['BINANCE', 'offline'],
    ['Central Pattana', 'online'],
    ['Smartlog', 'online'],
  ] as const
).map(([id, status]) => ({ id, status }))

const MIXED: ShownStatus[] = ['online', 'offline', null, 'coming_soon']
const DATASETS: [string, Sys[]][] = [
  ['0', []],
  ['1', make(1)],
  ['2', make(2)],
  ['3', make(3, (i) => MIXED[i])],
  ['12 (prod)', PROD],
  ['15', make(15, (i) => MIXED[i % 4])],
  ['50', make(50, (i) => MIXED[i % 4])],
]

/** Centres in px for a band: every shown node plus the band's "+N" node */
function centres(
  L: HubLayout<Sys>,
  band: 'ring' | 'tablet' | 'phone',
  width: number,
): [number, number][] {
  const h = band === 'ring' ? width : width / FAN_ASPECT
  const px = (p: HubPoint): [number, number] => [(p.x / 100) * width, (p.y / 100) * h]
  const pts: HubPoint[] = []
  for (const n of L.nodes) {
    if (band === 'ring') pts.push(n.ring)
    else if (band === 'tablet') pts.push(n.tablet)
    else if (n.phone) pts.push(n.phone)
  }
  if (band === 'ring' && L.moreWide) pts.push(L.moreWide.ring)
  if (band === 'tablet' && L.moreWide) pts.push(L.moreWide.tablet)
  if (band === 'phone' && L.morePhone) pts.push(L.morePhone.phone)
  return pts.map(px)
}

const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** [band, box width, node size, core size]: the plan's boxes (landing.css ships 640 for the tablet
    fan and 32px nodes below 360, for the square check below) */
const BOXES: ['ring' | 'tablet' | 'phone', number, number, number][] = [
  ['ring', 320, 44, 72],
  ['ring', 420, 48, 80],
  ['phone', 288, 36, 56],
  ['phone', 358, 40, 56],
  ['tablet', 560, 44, 64],
  ['tablet', 640, 44, 64],
]

describe('hubLayout', () => {
  it('orders online, then status unknown, offline, coming soon, keeping display order', () => {
    const order = hubOrder([
      { id: 'a', status: 'coming_soon' as ShownStatus },
      { id: 'b', status: 'offline' as ShownStatus },
      { id: 'c', status: null },
      { id: 'd', status: 'online' as ShownStatus },
      { id: 'e', status: 'offline' as ShownStatus },
      { id: 'f', status: 'online' as ShownStatus },
    ])
    expect(order.map((s) => s.id)).toEqual(['d', 'f', 'c', 'b', 'e', 'a'])
    expect(hubLayout(PROD).nodes.map((n) => n.system.id)).toEqual([
      'TINEDY',
      'SLS',
      'QERP',
      'Project V',
      'ENEOS Industrial',
      'ENEOS',
      'Central Pattana',
      'Smartlog',
      'ELAS',
      'Bangkok Air',
      'rws',
      'BINANCE',
    ])
  })

  it.each([
    // n, nodes rendered, wide +N, phone-visible nodes, phone +N
    [0, 0, null, 0, null],
    [1, 1, null, 1, null],
    [2, 2, null, 2, null],
    [3, 3, null, 3, null],
    [8, 8, null, 8, null],
    [9, 9, null, 7, 2],
    [12, 12, null, 7, 5],
    [15, 11, 4, 7, 8],
    [50, 11, 39, 7, 43],
  ])(
    '%i systems: %i nodes, +%s wide, %i on phones, +%s on phones',
    (n, shown, moreW, phone, moreP) => {
      const L = hubLayout(make(n))
      expect(L.nodes).toHaveLength(shown)
      expect(L.moreWide?.count ?? null).toBe(moreW)
      expect(L.nodes.filter((x) => !x.hideOnPhone)).toHaveLength(phone)
      expect(L.morePhone?.count ?? null).toBe(moreP)
      // nodes hidden on phones are the last ones, and have no phone position or beam
      L.nodes.forEach((x, i) => {
        expect(x.hideOnPhone).toBe(i >= phone)
        expect(x.phone === null).toBe(x.hideOnPhone)
        expect(x.beam.phone === null).toBe(x.hideOnPhone)
      })
      // every system is shown or counted, in every band
      expect(shown + (moreW ?? 0)).toBe(n)
      expect(phone + (moreP ?? 0)).toBe(n)
    },
  )

  it('production (12): all 12 on the ring and the tablet fan; 7 + "+5" on phones', () => {
    const L = hubLayout(PROD)
    expect(L.slotsWide).toBe(12)
    expect(L.moreWide).toBeNull()
    expect(L.slotsPhone).toBe(8)
    expect(L.morePhone?.count).toBe(5)
  })

  it('one system: one node straight up from the core (ring -90deg, fan 270deg)', () => {
    const [n] = hubLayout(make(1)).nodes
    expect(n.ring).toEqual({ x: 50, y: 9 })
    expect(n.tablet.x).toBe(50)
    expect(n.tablet.y).toBeCloseTo(FAN_CORE_Y - 42 * FAN_ASPECT, 3)
  })

  it('small fans span (K - 1) * 30deg around 270deg; 6+ span 192-348deg', () => {
    expect([0, 1].map((i) => fanAngle(i, 2))).toEqual([255, 285])
    expect([0, 1, 2].map((i) => fanAngle(i, 3))).toEqual([240, 270, 300])
    expect(fanAngle(0, 6)).toBe(195)
    expect(fanAngle(0, 7)).toBe(192)
    expect(fanAngle(11, 12)).toBe(348)
  })

  describe.each(DATASETS)('%s systems', (_name, systems) => {
    const L = hubLayout(systems)

    it.each(BOXES)(
      '%s box %ipx (node %i, core %i): no collisions, clear of the core, inside the box',
      (band, width, node, core) => {
        const pts = centres(L, band, width)
        const h = band === 'ring' ? width : width / FAN_ASPECT
        const c: [number, number] =
          band === 'ring' ? [width / 2, width / 2] : [width / 2, (FAN_CORE_Y / 100) * h]
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++)
            expect(dist(pts[i], pts[j])).toBeGreaterThanOrEqual(node + 8)
          expect(dist(pts[i], c)).toBeGreaterThanOrEqual((node + core) / 2 + 8)
          expect(pts[i][0] - node / 2).toBeGreaterThanOrEqual(0)
          expect(pts[i][0] + node / 2).toBeLessThanOrEqual(width)
          expect(pts[i][1] - node / 2).toBeGreaterThanOrEqual(0)
          expect(pts[i][1] + node / 2).toBeLessThanOrEqual(h)
        }
        // the core is inside the box too
        expect(c[1] + core / 2).toBeLessThanOrEqual(h)
      },
    )

    it.each([
      ['phone', 288, 32],
      ['phone', 328, 36],
      ['phone', 358, 36],
      ['phone', 560, 40],
      ['tablet', 640, 44],
      ['ring', 320, 44],
      ['ring', 420, 48],
    ] as const)(
      '%s box %ipx: square %ipx nodes never overlap, diagonal neighbours included',
      (band, width, node) => {
        const pts = centres(L, band, width)
        for (let i = 0; i < pts.length; i++)
          for (let j = i + 1; j < pts.length; j++) {
            const gap = Math.max(Math.abs(pts[i][0] - pts[j][0]), Math.abs(pts[i][1] - pts[j][1]))
            expect(gap).toBeGreaterThanOrEqual(node + 1)
          }
      },
    )

    it('beams run from the node centre to the core centre in each viewBox', () => {
      const ends = (d: string) => {
        const m = /^M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)$/.exec(d)
        expect(m).not.toBeNull()
        return m!.slice(1).map(Number)
      }
      for (const n of L.nodes) {
        const [x0, y0, x1, y1] = ends(n.beam.ring)
        expect(x0).toBeCloseTo((n.ring.x / 100) * RING_VIEW, 2)
        expect(y0).toBeCloseTo((n.ring.y / 100) * RING_VIEW, 2)
        expect([x1, y1]).toEqual([RING_VIEW / 2, RING_VIEW / 2])
        const t = ends(n.beam.tablet)
        expect(t[0]).toBeCloseTo((n.tablet.x / 100) * FAN_VIEW_W, 2)
        expect(t[1]).toBeCloseTo((n.tablet.y / 100) * FAN_VIEW_H, 2)
        expect(t[2]).toBe(FAN_VIEW_W / 2)
        expect(t[3]).toBeCloseTo((FAN_CORE_Y / 100) * FAN_VIEW_H, 6)
        if (n.phone) {
          const p = ends(n.beam.phone!)
          expect(p[0]).toBeCloseTo((n.phone.x / 100) * FAN_VIEW_W, 2)
          expect(p[1]).toBeCloseTo((n.phone.y / 100) * FAN_VIEW_H, 2)
          expect(p[2]).toBe(FAN_VIEW_W / 2)
          expect(p[3]).toBeCloseTo((FAN_CORE_Y / 100) * FAN_VIEW_H, 6)
        }
      }
    })
  })

  it('the fan box keeps the 500 x 300 viewBox aspect (5:3)', () => {
    expect(FAN_VIEW_W / FAN_VIEW_H).toBeCloseTo(FAN_ASPECT, 6)
  })
})

describe('trimBeam', () => {
  it('trims a beam from the node plate edge to the core rim, on the same line', () => {
    // 3-4-5 line, 100 long: node radius 20, core radius 30
    expect(trimBeam('M0 0L60 80', 20, 30)).toBe('M12 16L42 56')
    expect(trimBeam('M200 36L200 200', 24, 38)).toBe('M200 60L200 162')
  })

  it('leaves the beam as it is when it cannot be trimmed', () => {
    expect(trimBeam('M0 0L10 0', 6, 6)).toBe('M0 0L10 0')
    expect(trimBeam('M0 0C1 1 2 2 3 3', 1, 1)).toBe('M0 0C1 1 2 2 3 3')
    expect(trimBeam('M0 0L60 80', Number.NaN, 1)).toBe('M0 0L60 80')
  })

  it('every ring and fan beam keeps a visible run at the smallest node and core sizes', () => {
    const L = hubLayout(PROD)
    for (const n of L.nodes) {
      // ring 320 box (node 44, core 72): u = 400 / 320
      expect(trimBeam(n.beam.ring, 22 * 1.25, 36 * 1.25)).not.toBe(n.beam.ring)
      // phone fan 288 box (node 32, core 56): u = 500 / 288
      if (n.beam.phone) expect(trimBeam(n.beam.phone, 16 * (500 / 288), 28 * (500 / 288))).not.toBe(n.beam.phone)
    }
  })
})

describe('rovingTarget', () => {
  it('arrows wrap, Home and End jump, other keys do nothing', () => {
    expect(rovingTarget('ArrowRight', 0, 3)).toBe(1)
    expect(rovingTarget('ArrowDown', 2, 3)).toBe(0)
    expect(rovingTarget('ArrowLeft', 0, 3)).toBe(2)
    expect(rovingTarget('ArrowUp', 1, 3)).toBe(0)
    expect(rovingTarget('Home', 2, 3)).toBe(0)
    expect(rovingTarget('End', 0, 3)).toBe(2)
    expect(rovingTarget('Enter', 0, 3)).toBeNull()
    expect(rovingTarget('ArrowRight', 0, 0)).toBeNull()
  })
})
