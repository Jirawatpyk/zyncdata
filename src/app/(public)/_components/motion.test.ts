import { describe, it, expect, vi, afterEach } from 'vitest'
import { arcStrokeWidth, isPhoneLayout, prefersReducedMotion, runLight } from './motion'

afterEach(() => vi.unstubAllGlobals())

describe('motion helpers', () => {
  it('prefersReducedMotion reads the media query', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' }))
    expect(prefersReducedMotion()).toBe(true)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    expect(prefersReducedMotion()).toBe(false)
  })

  it('isPhoneLayout: narrow, or short below 1280', () => {
    expect(isPhoneLayout(767, 900)).toBe(true)
    expect(isPhoneLayout(768, 900)).toBe(false)
    expect(isPhoneLayout(1000, 450)).toBe(true)
    expect(isPhoneLayout(1280, 450)).toBe(false)
  })

  it('arcStrokeWidth: 10 on phones, else 2.1% of the width within 16-30', () => {
    expect(arcStrokeWidth(390, true)).toBe(10)
    expect(arcStrokeWidth(768, false)).toBe(16)
    expect(arcStrokeWidth(1024, false)).toBe(22)
    expect(arcStrokeWidth(1920, false)).toBe(30)
  })

  it('runLight: a dash enters at a and leaves at L - a, fading in and out', () => {
    const animate = vi.fn(() => ({}) as Animation)
    const el = { animate } as unknown as Element
    runLight(el, 1000, 300, 100, 1600, 0.08)
    const [frames, timing] = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions]
    expect(timing).toEqual({ duration: 1600, easing: 'cubic-bezier(.45,0,.3,1)' })
    expect(frames.map((f) => f.offset)).toEqual([0, 0.08, 0.9, 1])
    expect(frames.map((f) => f.opacity)).toEqual([0, 1, 1, 0])
    expect(frames[0]).toMatchObject({ strokeDasharray: '300 1600', strokeDashoffset: '200.0' })
    expect(frames[3]).toMatchObject({ strokeDashoffset: '-900.0' })
  })

  it('runLight does nothing without WAAPI or a length', () => {
    expect(runLight({} as Element, 1000, 300, 0, 1600, 0.08)).toBeNull()
    const animate = vi.fn()
    expect(runLight({ animate } as unknown as Element, 0, 300, 0, 1600, 0.08)).toBeNull()
    expect(animate).not.toHaveBeenCalled()
  })
})
