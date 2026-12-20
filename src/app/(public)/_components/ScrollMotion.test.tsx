import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, act, cleanup } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hasReducedMotionListener, prefersReducedMotion as motionReduced } from 'motion/react'
import ScrollMotion from './ScrollMotion'

// ── jsdom stubs: matchMedia, IntersectionObserver, CSS.supports, WAAPI, layout ──

let reduced = false
let viewTimeline = true
/** Change listeners on the reduced-motion query: Motion's own first, then the island's */
const mqListeners = new Set<() => void>()

type IOEntry = Partial<IntersectionObserverEntry>
class FakeIO {
  static instances: FakeIO[] = []
  observed: Element[] = []
  constructor(
    public callback: (entries: IOEntry[]) => void,
    public options?: IntersectionObserverInit,
  ) {
    FakeIO.instances.push(this)
  }
  observe(el: Element) {
    this.observed.push(el)
  }
  unobserve(el: Element) {
    this.observed = this.observed.filter((e) => e !== el)
  }
  disconnect() {
    this.observed = []
  }
  fire(entries: IOEntry[]) {
    act(() => this.callback(entries))
  }
}
/** The row observer (rootMargin -10% at the bottom) and the section-visibility one */
const rowIO = () => FakeIO.instances.find((i) => i.options?.rootMargin === '0px 0px -10% 0px')
const visIO = () => FakeIO.instances.find((i) => i.options?.rootMargin === '100% 0px')

const animate = vi.fn<(frames: Keyframe[], timing: KeyframeAnimationOptions) => unknown>(() => ({ cancel: vi.fn() }))
const animated = () => animate.mock.contexts as Element[]

beforeEach(() => {
  reduced = false
  viewTimeline = true
  mqListeners.clear()
  // Motion's reduced-motion state is per page: start each test fresh (it re-reads this stub)
  hasReducedMotionListener.current = false
  motionReduced.current = null
  FakeIO.instances = []
  animate.mockClear()
  vi.stubGlobal('IntersectionObserver', FakeIO)
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('reduce') ? reduced : false
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => {
      mqListeners.add(fn)
    },
    removeEventListener: (_: string, fn: () => void) => {
      mqListeners.delete(fn)
    },
  }))
  vi.stubGlobal('CSS', { supports: (q: string) => (q.includes('animation-timeline') ? viewTimeline : true) })
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate })
  // Layout: rows, nodes and the section read their top from data-top (jsdom innerHeight is 768)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = Number((this as HTMLElement).dataset?.top ?? 0)
    const height = Number((this as HTMLElement).dataset?.h ?? 100)
    return { top, bottom: top + height, left: 0, right: 1024, width: 1024, height, x: 0, y: top, toJSON() {} } as DOMRect
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  // @ts-expect-error test stub cleanup
  delete Element.prototype.animate
})

/** A row as SystemsSection renders it: two rail nodes, the pillar column, then cards and chips */
function Row({ id, top, chips = 3 }: { id: string; top: number; chips?: number }) {
  return (
    <div id={id} className="row" data-top={top}>
      <span aria-hidden="true" className="rn rs-l" data-top={top + 64}>
        <i />
      </span>
      <span aria-hidden="true" className="rn rs-r" data-top={top + 64}>
        <i />
      </span>
      <div className="rcol">
        <h3>{id}</h3>
      </div>
      <div className="rbody">
        <ul className="plist">
          <li>
            <a id={`${id}-card`} href="/auth/login">
              card
            </a>
          </li>
          <li>card 2</li>
        </ul>
        {chips > 0 && (
          <div className="pipe">
            <p className="plbl">In the pipeline</p>
            <ul className="pul">
              {Array.from({ length: chips }, (_, i) => (
                <li key={i}>
                  <button type="button" id={`${id}-chip-${i}`}>
                    chip
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function Page({
  rm = false,
  chips = 3,
  motion = true,
  r2Top = 900,
}: {
  rm?: boolean
  chips?: number
  motion?: boolean
  r2Top?: number
}) {
  return (
    <div className={rm ? 'dx rm' : 'dx'}>
      <section id="top" />
      <section id="systems" className="sys" data-top={500} data-h={2000}>
        <span aria-hidden="true" className="rail rs-l" />
        <span aria-hidden="true" className="rh rs-l" />
        <span aria-hidden="true" className="rail rs-r" />
        <span aria-hidden="true" className="rh rs-r" />
        {motion && <ScrollMotion />}
        <div className="rows">
          <Row id="r1" top={400} />
          <Row id="r2" top={r2Top} chips={chips} />
          <Row id="r3" top={1500} />
        </div>
      </section>
    </div>
  )
}

function renderPage(props: Parameters<typeof Page>[0] = {}) {
  const utils = render(<Page {...props} />)
  const row = (id: string) => utils.container.querySelector<HTMLElement>(`#${id}`)!
  const sys = utils.container.querySelector<HTMLElement>('#systems')!
  const armed = () => ['r1', 'r2', 'r3'].filter((id) => row(id).classList.contains('rv0'))
  return { ...utils, row, sys, armed }
}

describe('ScrollMotion', () => {
  it('renders nothing (server render too): the page is complete and static before and without JS', () => {
    expect(renderToString(<ScrollMotion />)).toBe('')
    const { container } = render(<ScrollMotion />)
    expect(container).toBeEmptyDOMElement()
  })

  it('arms only the rows that start below the fold, and picks the CSS rail mode', () => {
    const { sys, armed } = renderPage()
    expect(armed()).toEqual(['r2', 'r3'])
    expect(rowIO()!.observed.map((e) => e.id)).toEqual(['r2', 'r3'])
    expect(sys.classList.contains('rl')).toBe(true)
    expect(sys.classList.contains('rj')).toBe(false)
    expect(animate).not.toHaveBeenCalled()
  })

  it('never hides a row already painted at mount, even one in the bottom 10% of the viewport', () => {
    // innerHeight 768: 700 is past the 90% line (691) but still on screen; 768 starts just below it
    expect(renderPage({ r2Top: 700 }).armed()).toEqual(['r3'])
    cleanup()
    expect(renderPage({ r2Top: 768 }).armed()).toEqual(['r2', 'r3'])
  })

  it('reveals a row once as it enters view: column, then cards, then chips 35ms apart; never replays', () => {
    const { row, armed } = renderPage()
    rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
    expect(armed()).toEqual(['r3'])
    const r2 = row('r2')
    // column + 2 cards + pipeline label + 3 chips
    expect(animated()).toEqual([
      r2.querySelector('.rcol'),
      ...Array.from(r2.querySelectorAll('.plist > li')),
      r2.querySelector('.plbl'),
      ...Array.from(r2.querySelectorAll('.pul > li')),
    ])
    const timing = animate.mock.calls.map(([frames, t]) => [frames[0].transform, t.delay, t.duration])
    expect(timing).toEqual([
      ['translateY(16px)', 0, 560],
      ['translateY(16px)', 80, 520],
      ['translateY(16px)', 150, 520],
      ['translateY(8px)', 220, 400],
      ['translateY(8px)', 260, 400],
      ['translateY(8px)', 295, 400],
      ['translateY(8px)', 330, 400],
    ])
    expect(animate.mock.calls.every(([frames, t]) => frames[0].opacity === 0 && t.fill === 'backwards')).toBe(true)
    // it left the observer; a later report (scrolling back) never re-arms or replays it
    expect(rowIO()!.observed.map((e) => e.id)).toEqual(['r3'])
    rowIO()!.fire([{ target: row('r2'), isIntersecting: false }])
    rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
    expect(animate).toHaveBeenCalledTimes(7)
    expect(row('r2').classList.contains('rv0')).toBe(false)
  })

  it('caps the chip cascade at 300ms however many chips a line has', () => {
    const { row } = renderPage({ chips: 21 })
    rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
    const chipDelays = animate.mock.calls.slice(4).map(([, t]) => t.delay as number)
    expect(chipDelays).toHaveLength(21)
    expect(chipDelays[0]).toBe(260)
    expect(chipDelays[20] - chipDelays[0]).toBeCloseTo(300)
  })

  it('focus entering an armed row reveals it at once (keyboard, or a hub node sending focus to its card)', () => {
    const { row, armed } = renderPage()
    act(() => row('r3').querySelector<HTMLButtonElement>('#r3-chip-1')!.focus())
    expect(armed()).toEqual(['r2'])
    expect(animated()[0]).toBe(row('r3').querySelector('.rcol'))
  })

  it('prefers-reduced-motion: nothing armed, no rail mode, no animation', () => {
    reduced = true
    const { sys, armed } = renderPage()
    expect(armed()).toEqual([])
    expect(rowIO()).toBeUndefined()
    expect(sys.classList.contains('rl') || sys.classList.contains('rj')).toBe(false)
    expect(animate).not.toHaveBeenCalled()
  })

  it('the .dx.rm motion switch behaves like reduced motion', () => {
    const { sys, armed } = renderPage({ rm: true })
    expect(armed()).toEqual([])
    expect(sys.classList.contains('rl') || sys.classList.contains('rj')).toBe(false)
  })

  it('reduced motion turned on while rows wait: everything shows at once, rail static', () => {
    const { sys, armed } = renderPage()
    expect(armed()).toHaveLength(2)
    reduced = true
    act(() => mqListeners.forEach((fn) => fn()))
    expect(armed()).toEqual([])
    expect(sys.classList.contains('rl')).toBe(false)
    expect(animate).not.toHaveBeenCalled()
  })

  it('IntersectionObserver never reports: everything shows after 1.5s, without animation', () => {
    vi.useFakeTimers()
    const { armed } = renderPage()
    expect(armed()).toHaveLength(2)
    act(() => vi.advanceTimersByTime(1500))
    expect(armed()).toEqual([])
    expect(animate).not.toHaveBeenCalled()
  })

  it('no IntersectionObserver at all: nothing is ever hidden', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const { armed } = renderPage()
    expect(armed()).toEqual([])
  })

  it('unmount puts the section back to its finished, static look', () => {
    const { sys, armed, rerender } = renderPage()
    expect(armed()).toHaveLength(2)
    rerender(<Page motion={false} />)
    expect(armed()).toEqual([])
    expect(sys.className).toBe('sys')
  })

  it('without view timelines: the rail follows a rAF-throttled scroll progress while the section is near', () => {
    viewTimeline = false
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 0
    })
    const { sys } = renderPage()
    expect(sys.classList.contains('rj')).toBe(true)
    const railL = sys.querySelector<HTMLElement>('.rail.rs-l')!
    // off screen: no work on scroll
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(raf).not.toHaveBeenCalled()
    // near the viewport: section top 500, height 2000, 65% of 768 = 499.2 -> progress 0
    visIO()!.fire([{ target: sys, isIntersecting: true }])
    expect(raf).toHaveBeenCalledTimes(1)
    expect(railL.style.transform).toBe('scaleY(0.0000)')
    // nodes below the progress line are unlit (r1's node, at 464, is above it)
    expect(Array.from(sys.querySelectorAll('.rn.off')).map((n) => n.closest('.row')!.id)).toEqual(['r2', 'r2', 'r3', 'r3'])
    sys.dataset.top = '-500' // scrolled: (499.2 + 500) / 2000
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(railL.style.transform).toBe('scaleY(0.4996)')
    expect(sys.querySelector<HTMLElement>('.rh.rs-r')!.style.transform).toBe('translateY(-50.04%)')
    // nodes keep their measured offsets from the section top (-36, 464, 1064): only r3's stays unlit
    expect(Array.from(sys.querySelectorAll('.rn.off')).map((n) => n.closest('.row')!.id)).toEqual(['r3', 'r3'])
  })

  it('without view timelines: progress 0 is where the rail starts (its offset below the seam)', () => {
    viewTimeline = false
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 0
    })
    // the rail starts 100px into the section (landing.css --rt)
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('rail') ? 100 : 0
    })
    const { sys } = renderPage()
    const railL = sys.querySelector<HTMLElement>('.rail.rs-l')!
    // the 65% line (499.2) is above the rail's start (500 + 100): progress 0
    visIO()!.fire([{ target: sys, isIntersecting: true }])
    expect(railL.style.transform).toBe('scaleY(0.0000)')
    sys.dataset.top = '-500' // (499.2 + 500 - 100) / (2000 - 100)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    expect(railL.style.transform).toBe('scaleY(0.4733)')
    expect(sys.querySelector<HTMLElement>('.rh.rs-r')!.style.transform).toBe('translateY(-52.67%)')
  })

  it('has no leg stubs to manage: never toggles nostub', () => {
    const { sys } = renderPage()
    expect(sys.classList.contains('nostub')).toBe(false)
    expect(sys.querySelectorAll('.rstub')).toHaveLength(0)
  })
})
