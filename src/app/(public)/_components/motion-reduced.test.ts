/**
 * useCalm under the reduced-motion media query. Its own file: Motion keeps its reduced-motion state
 * per page (read from the media query on first use, then kept current by its change listener),
 * and each test file starts with a fresh page.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCalm } from './motion'

class VisibleIO {
  constructor(private cb: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.cb([{ target, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

beforeAll(() => {
  vi.stubGlobal('IntersectionObserver', VisibleIO)
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('prefers-reduced-motion'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterAll(() => vi.unstubAllGlobals())

describe('useCalm (prefers-reduced-motion: reduce)', () => {
  it('is calm even in view, visible and with nothing else holding it', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    // jsdom reports a hidden document by default: make it visible, so only the media query holds
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const el = document.createElement('div')
    document.body.appendChild(el)
    const ref = { current: el }
    const { result } = renderHook(() => useCalm(ref))
    act(() => {})
    expect(result.current).toBe(true)
    el.remove()
  })
})
