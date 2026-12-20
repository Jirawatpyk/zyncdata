import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, act } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hasReducedMotionListener, prefersReducedMotion as motionReduced } from 'motion/react'
import ClosingBowl, { LIGHT_MS } from './ClosingBowl'

// ── jsdom stubs: matchMedia, IntersectionObserver, SVG lengths, layout ──

let reduced = false
let panelTop = 2000 // below the fold (jsdom innerHeight is 768)
/** Change listeners on the reduced-motion query: Motion's own first, then the island's */
const mqListeners = new Set<() => void>()
/** The visitor switches reduced motion on mid-session */
const turnReducedOn = () =>
  act(() => {
    reduced = true
    mqListeners.forEach((fn) => fn())
  })

type IOEntry = Partial<IntersectionObserverEntry>
class FakeIO {
  static instances: FakeIO[] = []
  observed: Element[] = []
  constructor(public callback: (entries: IOEntry[]) => void) {
    FakeIO.instances.push(this)
  }
  observe(el: Element) {
    this.observed.push(el)
  }
  unobserve() {}
  disconnect() {
    this.observed = []
  }
  fire(entries: IOEntry[]) {
    this.callback(entries)
  }
}

beforeEach(() => {
  reduced = false
  panelTop = 2000
  FakeIO.instances = []
  // Motion's reduced-motion state is per page: start each test fresh (it re-reads this stub)
  hasReducedMotionListener.current = false
  motionReduced.current = null
  vi.stubGlobal('IntersectionObserver', FakeIO)
  mqListeners.clear()
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('reduce') ? reduced : false
    },
    media: query,
    addEventListener(_type: string, fn: () => void) {
      mqListeners.add(fn)
    },
    removeEventListener(_type: string, fn: () => void) {
      mqListeners.delete(fn)
    },
  }))
  Object.defineProperty(SVGElement.prototype, 'getTotalLength', { configurable: true, value: () => 1000 })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = this.classList.contains('cpanel') ? panelTop : 0
    return { top, bottom: top + 600, left: 0, right: 1000, width: 1000, height: 600, x: 0, y: top, toJSON() {} } as DOMRect
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  // @ts-expect-error test stub cleanup
  delete SVGElement.prototype.getTotalLength
})

function renderBowl() {
  const utils = render(
    <ClosingBowl>
      <p>Panel content</p>
    </ClosingBowl>,
  )
  const panel = utils.container.querySelector<HTMLElement>('.cpanel')!
  const path = () => panel.querySelector<SVGPathElement>('svg.bowl > path')!
  return { ...utils, panel, path }
}

/** The bowl's draw state: Motion's armed dash ('armed'), its draw ('drawing'), or complete (null) */
const drawState = (path: SVGPathElement) =>
  path.getAttribute('data-draw') ?? (path.hasAttribute('stroke-dasharray') ? 'dash' : null)
const lights = (panel: HTMLElement) => panel.querySelectorAll('svg.bowl .bowl-light')

const sent = (panel: HTMLElement, source: 'hero' | 'closing') =>
  act(() => {
    panel.querySelector('p')!.dispatchEvent(new CustomEvent('dx:sent', { bubbles: true, detail: { source } }))
  })

describe('ClosingBowl', () => {
  it('server render (no JS): a complete bowl per CSS band, no dash, no measured padding', () => {
    const html = renderToString(
      <ClosingBowl>
        <p>Panel content</p>
      </ClosingBowl>,
    )
    expect(html).toContain('class="bowl bowl-m"')
    expect(html).toContain('class="bowl bowl-t"')
    expect(html).toContain('class="bowl bowl-d"')
    expect(html).not.toContain('stroke-dash')
    expect(html).not.toContain('--bb')
    expect(html).toContain('Panel content')
  })

  it('after measuring: one bowl, hidden from assistive tech, and the panel padding from its geometry', () => {
    const { panel } = renderBowl()
    const svgs = panel.querySelectorAll('svg')
    expect(svgs).toHaveLength(1)
    expect(svgs[0]).toHaveAttribute('aria-hidden', 'true')
    // jsdom: 1024 wide -> legs geometry (912 wide panel)
    expect(svgs[0]).toHaveAttribute('viewBox', '0 0 912 1600')
    expect(panel.style.getPropertyValue('--bx')).toBe('41px')
    expect(panel.style.getPropertyValue('--bb')).toBe('160px')
  })

  it('reduced motion: renders complete and never arms the draw', () => {
    reduced = true
    const { path } = renderBowl()
    expect(drawState(path())).toBeNull()
    expect(FakeIO.instances).toHaveLength(0)
  })

  it('the .dx.rm motion switch behaves like reduced motion', () => {
    const { container } = render(
      <div className="dx rm">
        <ClosingBowl>
          <p>Panel content</p>
        </ClosingBowl>
      </div>,
    )
    expect(drawState(container.querySelector<SVGPathElement>('svg.bowl > path')!)).toBeNull()
    expect(FakeIO.instances).toHaveLength(0)
  })

  it('in view at load: complete, nothing to draw', () => {
    panelTop = 100
    const { path } = renderBowl()
    expect(drawState(path())).toBeNull()
    expect(FakeIO.instances).toHaveLength(0)
  })

  it('below the fold: armed (Motion pathLength), then draws once when the panel bottom comes into view', () => {
    vi.useFakeTimers()
    const { panel, path } = renderBowl()
    expect(drawState(path())).toBe('armed')
    // Motion's normalised dash: pathLength="1", the armed length a fraction of it
    expect(path()).toHaveAttribute('pathLength', '1')
    expect(path().getAttribute('stroke-dasharray')).toMatch(/^[\d.]+ [\d.]+$/)
    const io = FakeIO.instances.at(-1)!
    expect(io.observed).toEqual([panel])

    // Visible, but its bottom edge (the bowl) still more than 40px below view: wait
    act(() => io.fire([{ target: panel, isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 900 } as DOMRect }]))
    expect(drawState(path())).toBe('armed')

    act(() => io.fire([{ target: panel, isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 980 } as DOMRect }]))
    expect(drawState(path())).toBe('drawing')

    // 750ms later the draw has ended: the plain, complete bowl (never left half drawn)
    act(() => vi.advanceTimersByTime(749))
    expect(drawState(path())).toBe('drawing')
    act(() => vi.advanceTimersByTime(200))
    expect(drawState(path())).toBeNull()

    // it never replays
    act(() => io.fire([{ target: panel, isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 1000 } as DOMRect }]))
    expect(drawState(path())).toBeNull()
  })

  it('reduced motion switched on while armed: shows the bowl at once, with no draw', () => {
    const { path } = renderBowl()
    expect(drawState(path())).toBe('armed')
    turnReducedOn()
    expect(drawState(path())).toBeNull()
    // entering view later draws nothing
    const io = FakeIO.instances.at(-1)!
    act(() => io.fire([{ isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 1000 } as DOMRect }]))
    expect(drawState(path())).toBeNull()
  })

  it('a queued reveal skips the draw when reduced motion is on by then', () => {
    const { panel, path } = renderBowl()
    const io = FakeIO.instances.at(-1)!
    // Motion's live state says reduced (its own media-query listener keeps it current)
    motionReduced.current = true
    act(() => io.fire([{ target: panel, isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 1000 } as DOMRect }]))
    expect(drawState(path())).toBeNull()
  })

  it('drops its reduced-motion listener on unmount (Motion keeps its own)', () => {
    const { unmount } = renderBowl()
    // Motion's listener, then the bowl's
    expect(mqListeners.size).toBe(2)
    unmount()
    expect(mqListeners.size).toBe(1)
  })

  /** Move the panel (its top, in viewport px) and dispatch a scroll, with no IO callback */
  const scrollTo = (top: number) =>
    act(() => {
      panelTop = top
      window.dispatchEvent(new Event('scroll'))
    })

  it('an instant jump that crosses no IO threshold still draws it once the panel bottom is in view', () => {
    vi.useFakeTimers()
    const { path } = renderBowl()
    const io = FakeIO.instances.at(-1)!
    // IO reported once (the panel in view, bottom too far below), then never again
    act(() => io.fire([{ isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 900 } as DOMRect }]))
    scrollTo(300) // bottom 900: still more than 40px below the 768px view
    expect(drawState(path())).toBe('armed')
    scrollTo(150) // bottom 750: in view
    expect(drawState(path())).toBe('drawing')
    act(() => vi.advanceTimersByTime(1000))
    expect(drawState(path())).toBeNull()
    // never replays, and the listener is gone
    scrollTo(2000)
    scrollTo(100)
    expect(drawState(path())).toBeNull()
  })

  it('a fast scroll past the panel and back to the top: complete, never stuck armed', () => {
    const { path } = renderBowl()
    const io = FakeIO.instances.at(-1)!
    act(() => io.fire([{ isIntersecting: false, boundingClientRect: { bottom: 2600 } as DOMRect, intersectionRect: { bottom: 0 } as DOMRect }]))
    scrollTo(-900) // jumped past it: above the viewport
    expect(drawState(path())).toBeNull()
    scrollTo(2000) // back to the top
    expect(drawState(path())).toBeNull()
  })

  it('an IO report of the panel above the viewport shows it at once', () => {
    const { path } = renderBowl()
    const io = FakeIO.instances.at(-1)!
    act(() => io.fire([{ isIntersecting: false, boundingClientRect: { bottom: -10 } as DOMRect, intersectionRect: { bottom: 0 } as DOMRect }]))
    expect(drawState(path())).toBeNull()
  })

  it('drops its scroll listener on unmount', () => {
    const remove = vi.spyOn(window, 'removeEventListener')
    const { unmount } = renderBowl()
    unmount()
    expect(remove.mock.calls.some(([type]) => type === 'scroll')).toBe(true)
  })

  it('shows the bowl at once if IO never reports within 1.5s', () => {
    vi.useFakeTimers()
    const { path } = renderBowl()
    expect(drawState(path())).toBe('armed')
    act(() => vi.advanceTimersByTime(1500))
    expect(drawState(path())).toBeNull()
  })

  describe('success light', () => {
    it('runs once around the bowl when the closing form is sent: glow and core, gone after 1.6s', () => {
      vi.useFakeTimers()
      panelTop = 100
      const { panel } = renderBowl()
      sent(panel, 'closing')
      expect(lights(panel)).toHaveLength(1)
      const paths = lights(panel)[0].querySelectorAll('path')
      expect(paths).toHaveLength(2)
      // a 30% dash with a full-length gap: one dash, entering at the panel top on the left
      paths.forEach((p) => {
        expect(p).toHaveAttribute('pathLength', '1')
        expect(p.getAttribute('stroke-dasharray')).toMatch(/^[\d.]+ 1$/)
      })
      act(() => vi.advanceTimersByTime(LIGHT_MS + 100))
      expect(lights(panel)).toHaveLength(0)
    })

    it('draws an armed bowl at once before the light runs', () => {
      const { panel, path } = renderBowl()
      expect(drawState(path())).toBe('armed')
      sent(panel, 'closing')
      expect(drawState(path())).toBeNull() // complete, no draw
      expect(lights(panel)).toHaveLength(1)
    })

    it('ignores the hero form', () => {
      panelTop = 100
      const { panel } = renderBowl()
      sent(panel, 'hero')
      expect(lights(panel)).toHaveLength(0)
    })

    it('reduced motion: no light run', () => {
      reduced = true
      const { panel } = renderBowl()
      sent(panel, 'closing')
      expect(lights(panel)).toHaveLength(0)
    })
  })
})
