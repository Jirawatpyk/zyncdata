import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { createRef } from 'react'
import {
  HL_MS,
  HL_OUT_MS,
  arcStrokeWidth,
  clearHighlight,
  highlight,
  isPhoneLayout,
  onReducedMotionChange,
  reducedMotionNow,
  useCalm,
} from './motion'
import { hasReducedMotionListener, prefersReducedMotion as motionReduced } from 'motion/react'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('motion helpers', () => {
  /** A reduced-motion media query the test can flip, with Motion's state reset to read it */
  function stubReducedQuery(initial: boolean) {
    let reduce = initial
    const listeners: (() => void)[] = []
    const queries: string[] = []
    vi.stubGlobal('matchMedia', (q: string) => {
      queries.push(q)
      return {
        get matches() {
          return reduce && q.includes('prefers-reduced-motion')
        },
        media: q,
        addEventListener: (_: string, fn: () => void) => listeners.push(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.splice(listeners.indexOf(fn), 1),
      }
    })
    hasReducedMotionListener.current = false
    motionReduced.current = null
    return {
      queries,
      listeners,
      flip(next: boolean) {
        reduce = next
        listeners.slice().forEach((fn) => fn())
      },
    }
  }

  it("reducedMotionNow reads Motion's live state (the same as MotionConfig), switching mid-session", () => {
    const q = stubReducedQuery(true)
    expect(reducedMotionNow()).toBe(true)
    // Motion's own query and listener: one source
    expect(q.queries).toEqual(['(prefers-reduced-motion)'])
    q.flip(false)
    expect(motionReduced.current).toBe(false)
    expect(reducedMotionNow()).toBe(false)
  })

  it('onReducedMotionChange: called with the new value after Motion has updated; unsubscribes', () => {
    const q = stubReducedQuery(false)
    const seen: [boolean, boolean][] = []
    const off = onReducedMotionChange((reduced) => seen.push([reduced, reducedMotionNow()]))
    // Motion's listener is installed first, so it updates before ours runs
    expect(q.listeners).toHaveLength(2)
    q.flip(true)
    expect(seen).toEqual([[true, true]])
    off()
    expect(q.listeners).toHaveLength(1)
    q.flip(false)
    expect(seen).toHaveLength(1)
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

})

describe('highlight', () => {
  beforeEach(() => vi.useFakeTimers())

  it('adds .hl, fades it out with .hlo after HL_MS, then removes both', () => {
    const el = document.createElement('div')
    highlight(el)
    expect(el.className).toBe('hl')
    vi.advanceTimersByTime(HL_MS)
    expect(el).toHaveClass('hl', 'hlo')
    vi.advanceTimersByTime(HL_OUT_MS)
    expect(el.className).toBe('')
  })

  it('one highlight at a time: a new one clears the last; clearHighlight clears it now', () => {
    const a = document.createElement('div')
    const b = document.createElement('div')
    highlight(a)
    highlight(b)
    expect(a.className).toBe('')
    expect(b).toHaveClass('hl')
    clearHighlight()
    expect(b.className).toBe('')
    vi.advanceTimersByTime(HL_MS + HL_OUT_MS)
    expect(b.className).toBe('')
  })
})

describe('useCalm', () => {
  /** IntersectionObserver that reports every observed element as `visible` */
  let visible = true
  class FakeIO {
    constructor(private cb: IntersectionObserverCallback) {}
    observe(target: Element) {
      this.cb([{ target, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }

  // Motion reads the reduced-motion media query once per page, so the "reduce" case has its own
  // file (motion-reduced.test.ts); here it is always off
  function stubReducedMotion(reduce: boolean) {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: reduce && q.includes('prefers-reduced-motion'),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }

  let hiddenSpy: ReturnType<typeof vi.spyOn> | null = null
  function setHidden(hidden: boolean) {
    hiddenSpy?.mockRestore()
    hiddenSpy = vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
  }

  /** Render the hook on an element inside a `.dx` root (with `.rm` when asked) */
  function renderCalm({ rm = false, extra = false } = {}) {
    const root = document.createElement('div')
    root.className = rm ? 'dx rm' : 'dx'
    const el = document.createElement('div')
    root.appendChild(el)
    document.body.appendChild(root)
    const ref = createRef<HTMLDivElement>() as { current: HTMLDivElement | null }
    ref.current = el
    const hook = renderHook(({ x }) => useCalm(ref, x), { initialProps: { x: extra } })
    // the .rm check runs after mount
    act(() => {
      vi.runOnlyPendingTimers()
    })
    return { ...hook, cleanup: () => root.remove() }
  }

  beforeEach(() => {
    vi.useFakeTimers()
    visible = true
    vi.stubGlobal('IntersectionObserver', FakeIO)
    stubReducedMotion(false)
    setHidden(false)
  })
  afterEach(() => {
    hiddenSpy?.mockRestore()
    hiddenSpy = null
  })

  it('false when in view, visible, motion allowed and nothing else holds it', () => {
    const { result, cleanup } = renderCalm()
    expect(result.current).toBe(false)
    cleanup()
  })

  it('true inside a .rm (reduced motion) page', () => {
    const { result, cleanup } = renderCalm({ rm: true })
    expect(result.current).toBe(true)
    cleanup()
  })

  it('true while the tab is hidden, and false again when it shows', () => {
    setHidden(true)
    const { result, cleanup } = renderCalm()
    expect(result.current).toBe(true)
    setHidden(false)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe(false)
    cleanup()
  })

  it('true when the caller says so (extra: stale data, a hot node)', () => {
    const { result, rerender, cleanup } = renderCalm({ extra: true })
    expect(result.current).toBe(true)
    rerender({ x: false })
    expect(result.current).toBe(false)
    cleanup()
  })

  it('true while the root is off screen', () => {
    visible = false
    const { result, cleanup } = renderCalm()
    expect(result.current).toBe(true)
    cleanup()
  })
})
