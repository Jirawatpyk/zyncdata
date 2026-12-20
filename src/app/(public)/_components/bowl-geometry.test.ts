import { describe, it, expect } from 'vitest'
import { bowlGeometry } from './bowl-geometry'

describe('bowlGeometry (comp renderVals "Closing arc")', () => {
  it('1440: legs run up past the panel top beside the 720px content', () => {
    const g = bowlGeometry(1440, 1440, 900)
    expect(g).toMatchObject({ padX: 56, padB: 114, viewWidth: 1216, height: 1600, stroke: 30, glow: 51, core: 14, blur: 7 })
    expect(g.d).toBe('M64.0 0 L64.0 1407.7 A544.0 152.3 0 0 0 1152.0 1407.7 L1152.0 0')
  })

  it('1024: the panel narrows with the page (56px gutters)', () => {
    const g = bowlGeometry(1024, 1024, 900)
    expect(g).toMatchObject({ viewWidth: 912, height: 1600, stroke: 22, padX: 41, padB: 160 })
    expect(g.d.startsWith('M64.0 0 L64.0 ')).toBe(true)
  })

  it('caps the panel at 1328px on wide pages', () => {
    expect(bowlGeometry(1920, 1920, 1080)).toMatchObject({ viewWidth: 1216, padB: 114 })
  })

  it('820: no room for legs, a shallow bowl under the content', () => {
    const g = bowlGeometry(820, 820, 1180)
    expect(g).toMatchObject({ viewWidth: 772, height: 107, padB: 127, stroke: 17, padX: 33 })
    expect(g.d).toBe('M16.5 10.5 A1247.0 1247.0 0 0 0 755.5 10.5')
  })

  it('390 phone: a thin shallow bowl (10px stroke) in 20px gutters', () => {
    const g = bowlGeometry(390, 390, 844)
    expect(g).toMatchObject({ viewWidth: 350, height: 72, padB: 92, stroke: 10, padX: 20, blur: 4 })
    expect(g.d).toBe('M16 7 A411.0 411.0 0 0 0 334.0 7')
  })

  it('treats a short window below 1280 as a phone (landscape)', () => {
    expect(bowlGeometry(900, 900, 420).stroke).toBe(10)
  })

  it('never computes below 320 wide', () => {
    expect(bowlGeometry(200, 200, 600)).toEqual(bowlGeometry(320, 200, 600))
  })
})
