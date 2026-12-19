import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, act } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import ClosingBowl from './ClosingBowl'

// ── jsdom stubs: matchMedia, IntersectionObserver, SVG lengths, WAAPI, layout ──

let reduced = false
let panelTop = 2000 // below the fold (jsdom innerHeight is 768)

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

type FakeAnimation = { onfinish: null | (() => void); cancel: () => void }
const animate = vi.fn<(frames: Keyframe[], timing: KeyframeAnimationOptions) => FakeAnimation>(() => ({ onfinish: null, cancel: vi.fn() }))

beforeEach(() => {
  reduced = false
  panelTop = 2000
  FakeIO.instances = []
  animate.mockClear()
  vi.stubGlobal('IntersectionObserver', FakeIO)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') ? reduced : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
  Object.defineProperty(SVGElement.prototype, 'getTotalLength', { configurable: true, value: () => 1000 })
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate })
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
  // @ts-expect-error test stub cleanup
  delete Element.prototype.animate
})

function renderBowl() {
  const utils = render(
    <ClosingBowl>
      <p>Panel content</p>
    </ClosingBowl>,
  )
  const panel = utils.container.querySelector<HTMLElement>('.cpanel')!
  const path = () => panel.querySelector<SVGPathElement>('svg.bowl > path')!
  const group = () => panel.querySelector('svg.bowl g')!
  return { ...utils, panel, path, group }
}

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
    expect(path().style.strokeDasharray).toBe('')
    expect(FakeIO.instances).toHaveLength(0)
  })

  it('in view at load: complete, nothing to draw', () => {
    panelTop = 100
    const { path } = renderBowl()
    expect(path().style.strokeDasharray).toBe('')
    expect(FakeIO.instances).toHaveLength(0)
  })

  it('below the fold: armed, then draws once when the panel bottom comes into view', () => {
    const { panel, path } = renderBowl()
    expect(path().style.strokeDasharray).toBe('1000 1012')
    const io = FakeIO.instances.at(-1)!
    expect(io.observed).toEqual([panel])

    // Visible, but its bottom edge (the bowl) still more than 40px below view: wait
    act(() => io.fire([{ target: panel, isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 900 } as DOMRect }]))
    expect(animate).not.toHaveBeenCalled()

    act(() => io.fire([{ target: panel, isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 980 } as DOMRect }]))
    expect(animate).toHaveBeenCalledTimes(1)
    const [frames, timing] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions]
    expect(frames).toHaveLength(2)
    expect(timing).toMatchObject({ duration: 750 })

    // finished: the dash is cleared and the bowl stays complete
    const anim = animate.mock.results[0].value as { onfinish: () => void }
    act(() => anim.onfinish())
    expect(path().style.strokeDasharray).toBe('')

    // it never replays
    act(() => io.fire([{ target: panel, isIntersecting: true, boundingClientRect: { bottom: 1000 } as DOMRect, intersectionRect: { bottom: 1000 } as DOMRect }]))
    expect(animate).toHaveBeenCalledTimes(1)
  })

  it('shows the bowl at once if IO never reports within 1.5s', () => {
    vi.useFakeTimers()
    const { path } = renderBowl()
    expect(path().style.strokeDasharray).not.toBe('')
    act(() => vi.advanceTimersByTime(1500))
    expect(path().style.strokeDasharray).toBe('')
    expect(animate).not.toHaveBeenCalled()
  })

  describe('success light', () => {
    it('runs once around the bowl when the closing form is sent', () => {
      panelTop = 100
      const { panel, group } = renderBowl()
      sent(panel, 'closing')
      expect(animate).toHaveBeenCalledTimes(1)
      expect(animate.mock.contexts[0]).toBe(group())
      expect(animate.mock.calls[0][1]).toMatchObject({ duration: 1600 })
    })

    it('draws an armed bowl at once before the light runs', () => {
      const { panel, path } = renderBowl()
      sent(panel, 'closing')
      expect(path().style.strokeDasharray).toBe('')
      expect(animate).toHaveBeenCalledTimes(1) // the light only, no draw
    })

    it('ignores the hero form', () => {
      panelTop = 100
      const { panel } = renderBowl()
      sent(panel, 'hero')
      expect(animate).not.toHaveBeenCalled()
    })

    it('reduced motion: no light run', () => {
      reduced = true
      const { panel } = renderBowl()
      sent(panel, 'closing')
      expect(animate).not.toHaveBeenCalled()
    })
  })
})
