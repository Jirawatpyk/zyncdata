import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, act, cleanup } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hasReducedMotionListener, prefersReducedMotion as motionReduced } from 'motion/react'
import ScrollMotion, { PULSE, REVEAL } from './ScrollMotion'
import { SPINE_NODE_MARGIN } from './spine-motion'
import { WAVE_END_MS } from './motion'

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
/** The row observer (rootMargin -10% at the bottom), the spine's node observer and the card one */
const rowIO = () => FakeIO.instances.find((i) => i.options?.rootMargin === '0px 0px -10% 0px')
const nodeIO = () => FakeIO.instances.find((i) => i.options?.rootMargin === SPINE_NODE_MARGIN)
const cardIO = () => FakeIO.instances.find((i) => i.options?.threshold === PULSE.visible)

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

/**
 * A row as SystemsSection renders it: the heading band (with the spine node), the stage (photo +
 * featured card), the compact cards (online, offline, unknown) and the pipeline chips
 */
function Row({ id, top, chips = 3, cards = 3, featured = true }: { id: string; top: number; chips?: number; cards?: number; featured?: boolean }) {
  return (
    <div id={id} className="row" data-top={top}>
      <div className="rhead">
        <span aria-hidden="true" className="spn-n" data-top={top + 60}>
          <i />
        </span>
        <h3>{id}</h3>
      </div>
      {featured && (
        <div className="rstage">
          <div className="lph" />
          <div className="sfw">
            <a id={`${id}-feat`} className="pill lv scd sfeat" href="/auth/login">
              <span className="pdot" />
            </a>
          </div>
        </div>
      )}
      <ul className="plist">
        {Array.from({ length: cards }, (_, i) => (
          <li key={i}>
            {i === 0 ? (
              <a id={`${id}-card`} className="pill lv scd" href="/auth/login">
                <span className="pdot" />
              </a>
            ) : i === 1 ? (
              <div id={`${id}-off`} className="ps">
                <span className="pdot d-off" />
              </div>
            ) : (
              <a id={`${id}-unk-${i}`} className="pill lv scd" href="/auth/login">
                <span className="pdot d-unk" />
              </a>
            )}
          </li>
        ))}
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
  )
}

function Page({
  rm = false,
  chips = 3,
  cards = 3,
  motion = true,
  r2Top = 900,
  latest = new Date().toISOString(),
}: {
  rm?: boolean
  chips?: number
  cards?: number
  motion?: boolean
  r2Top?: number
  latest?: string
}) {
  return (
    <div className={rm ? 'dx rm' : 'dx'}>
      <section id="top" />
      <section id="systems" className="sys" data-top={500} data-h={2000} data-latest={latest}>
        <span aria-hidden="true" className="spn" />
        <span aria-hidden="true" className="spn-h" />
        {motion && <ScrollMotion />}
        <div className="rows">
          <Row id="r1" top={100} />
          <Row id="r2" top={r2Top} chips={chips} cards={cards} />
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
  const node = (id: string) => row(id).querySelector<HTMLElement>('.spn-n')!
  const pulsed = () => Array.from(sys.querySelectorAll('.pz')).map((e) => e.id)
  return { ...utils, row, sys, armed, node, pulsed }
}

/** The spine reaches a row's node (the node observer reports it) */
const reach = (node: Element) => nodeIO()!.fire([{ target: node, isIntersecting: true }])
/** Cards come into view (the card observer reports them at the given ratio) */
const see = (cards: Element[], ratio = 1) =>
  cardIO()!.fire(cards.map((target) => ({ target, isIntersecting: true, intersectionRatio: ratio })))

describe('ScrollMotion', () => {
  it('renders nothing (server render too): the page is complete and static before and without JS', () => {
    expect(renderToString(<ScrollMotion />)).toBe('')
    const { container } = render(<ScrollMotion />)
    expect(container).toBeEmptyDOMElement()
  })

  it('arms only the rows that start below the fold, and attaches the spine (CSS mode)', () => {
    const { sys, armed, node } = renderPage()
    expect(armed()).toEqual(['r2', 'r3'])
    expect(rowIO()!.observed.map((e) => e.id)).toEqual(['r2', 'r3'])
    expect(sys.classList.contains('rl')).toBe(true)
    expect(sys.classList.contains('rj')).toBe(false)
    // nodes below the 65vh line wait dark; r1's (160) is above it
    expect(['r1', 'r2', 'r3'].map((id) => node(id).classList.contains('off'))).toEqual([false, true, true])
    expect(animate).not.toHaveBeenCalled()
  })

  it('never hides a row already painted at mount, even one in the bottom 10% of the viewport', () => {
    // innerHeight 768: 700 is past the 90% line (691) but still on screen; 768 starts just below it
    expect(renderPage({ r2Top: 700 }).armed()).toEqual(['r3'])
    cleanup()
    expect(renderPage({ r2Top: 768 }).armed()).toEqual(['r2', 'r3'])
  })

  it('reveals a row once: heading and photo, featured one step later, then cards and chips ≤60ms apart; never replays', () => {
    const { row, armed } = renderPage()
    rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
    expect(armed()).toEqual(['r3'])
    const r2 = row('r2')
    expect(animated()).toEqual([
      r2.querySelector('.rhead'),
      r2.querySelector('.rstage > .lph'),
      r2.querySelector('.sfw'),
      ...Array.from(r2.querySelectorAll('.plist > li')),
      r2.querySelector('.plbl'),
      ...Array.from(r2.querySelectorAll('.pul > li')),
    ])
    const timing = animate.mock.calls.map(([frames, t]) => [frames[0].transform, t.delay, t.duration])
    expect(timing).toEqual([
      ['translateY(12px)', 0, 400],
      ['none', 0, 400], // the photo only fades
      ['translateY(12px)', 60, 400],
      ['translateY(12px)', 120, 400],
      ['translateY(12px)', 150, 400],
      ['translateY(12px)', 180, 400],
      ['translateY(12px)', 210, 400],
      ['translateY(12px)', 240, 400],
      ['translateY(12px)', 270, 400],
      ['translateY(12px)', 300, 400],
    ])
    expect(animate.mock.calls.every(([frames, t]) => frames[0].opacity === 0 && t.fill === 'backwards')).toBe(true)
    // it left the observer; a later report (scrolling back) never re-arms or replays it
    expect(rowIO()!.observed.map((e) => e.id)).toEqual(['r3'])
    rowIO()!.fire([{ target: row('r2'), isIntersecting: false }])
    rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
    expect(animate).toHaveBeenCalledTimes(10)
    expect(row('r2').classList.contains('rv0')).toBe(false)
  })

  it('a few items step 60ms; many (the 50-system line) squeeze so every reveal ends by 700ms', () => {
    const { row } = renderPage({ chips: 0, cards: 2 })
    rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
    expect(animate.mock.calls.slice(3).map(([, t]) => t.delay)).toEqual([120, 180])
    cleanup()
    animate.mockClear()
    FakeIO.instances = []
    const big = renderPage({ chips: 12, cards: 40 })
    rowIO()!.fire([{ target: big.row('r2'), isIntersecting: true }])
    const ends = animate.mock.calls.map(([, t]) => (t.delay as number) + (t.duration as number))
    expect(Math.max(...ends)).toBeLessThanOrEqual(REVEAL.startCap + REVEAL.ms)
    expect(Math.max(...ends)).toBe(700)
  })

  it('focus entering an armed row reveals it at once (keyboard, or a hub node sending focus to its card)', () => {
    const { row, armed } = renderPage()
    act(() => row('r3').querySelector<HTMLButtonElement>('#r3-chip-1')!.focus())
    expect(armed()).toEqual(['r2'])
    expect(animated()[0]).toBe(row('r3').querySelector('.rhead'))
  })

  it('prefers-reduced-motion: nothing armed, no spine mode, no animation, no pulse', () => {
    reduced = true
    vi.useFakeTimers()
    const { sys, armed, pulsed } = renderPage()
    expect(armed()).toEqual([])
    expect(rowIO()).toBeUndefined()
    expect(sys.classList.contains('rl') || sys.classList.contains('rj')).toBe(false)
    expect(sys.querySelectorAll('.spn-n.off')).toHaveLength(0)
    act(() => vi.advanceTimersByTime(WAVE_END_MS + 1000))
    expect(cardIO()).toBeUndefined()
    expect(pulsed()).toEqual([])
    expect(animate).not.toHaveBeenCalled()
  })

  it('the .dx.rm motion switch behaves like reduced motion', () => {
    const { sys, armed } = renderPage({ rm: true })
    expect(armed()).toEqual([])
    expect(sys.classList.contains('rl') || sys.classList.contains('rj')).toBe(false)
    expect(nodeIO()).toBeUndefined()
  })

  it('reduced motion turned on while rows wait: everything shows at once, spine static and lit', () => {
    const { sys, armed } = renderPage()
    expect(armed()).toHaveLength(2)
    reduced = true
    act(() => mqListeners.forEach((fn) => fn()))
    expect(armed()).toEqual([])
    expect(sys.classList.contains('rl')).toBe(false)
    expect(sys.querySelectorAll('.spn-n.off')).toHaveLength(0)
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

  it('no IntersectionObserver at all: nothing is ever hidden, every node lit', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const { armed, sys } = renderPage()
    expect(armed()).toEqual([])
    expect(sys.querySelectorAll('.spn-n.off')).toHaveLength(0)
  })

  it('unmount puts the section back to its finished, static look', () => {
    const { sys, armed, rerender } = renderPage()
    expect(armed()).toHaveLength(2)
    rerender(<Page motion={false} />)
    expect(armed()).toEqual([])
    expect(sys.className).toBe('sys')
    expect(sys.querySelectorAll('.spn-n.off')).toHaveLength(0)
  })

  describe('online pulse', () => {
    it("the spine reaching a line arms its live online cards only (never offline or unknown); each pulses once when 60% in view", () => {
      vi.useFakeTimers()
      const { row, node, pulsed } = renderPage()
      // revealed first, as the row enters view before its node reaches the 65vh line
      rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
      act(() => vi.advanceTimersByTime(REVEAL.startCap + REVEAL.ms))
      expect(cardIO()).toBeUndefined()
      act(() => reach(node('r2')))
      expect(cardIO()!.observed.map((e) => e.id)).toEqual(['r2-feat', 'r2-card'])
      // less than 60% in view: nothing yet
      act(() => see([row('r2').querySelector('#r2-feat')!], 0.4))
      expect(pulsed()).toEqual([])
      act(() => see([row('r2').querySelector('#r2-feat')!, row('r2').querySelector('#r2-card')!]))
      expect(pulsed()).toEqual(['r2-feat'])
      act(() => vi.advanceTimersByTime(PULSE.step))
      expect(pulsed()).toEqual(['r2-feat', 'r2-card'])
      expect(cardIO()!.observed).toEqual([])
      // never again: a second report or a second lighting adds nothing
      act(() => reach(node('r2')))
      expect(cardIO()!.observed).toEqual([])
    })

    it('cards of one line reported separately still pulse one step apart', () => {
      vi.useFakeTimers()
      const { row, node, pulsed } = renderPage()
      rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
      act(() => vi.advanceTimersByTime(REVEAL.startCap + REVEAL.ms))
      act(() => reach(node('r2')))
      act(() => see([row('r2').querySelector('#r2-feat')!]))
      act(() => see([row('r2').querySelector('#r2-card')!]))
      expect(pulsed()).toEqual(['r2-feat'])
      act(() => vi.advanceTimersByTime(PULSE.step))
      expect(pulsed()).toEqual(['r2-feat', 'r2-card'])
    })

    it('each card pulses as its own reveal lands: the featured card at 460ms, a compact card at its start + 400ms', () => {
      vi.useFakeTimers()
      const { row, node, pulsed } = renderPage()
      rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
      act(() => reach(node('r2')))
      act(() => see([row('r2').querySelector('#r2-feat')!, row('r2').querySelector('#r2-card')!]))
      // the featured card rises one step after the heading: it lands at 60 + 400
      act(() => vi.advanceTimersByTime(REVEAL.step + REVEAL.ms - 1))
      expect(pulsed()).toEqual([])
      act(() => vi.advanceTimersByTime(1))
      expect(pulsed()).toEqual(['r2-feat'])
      // the first compact card starts at two steps: it lands at 120 + 400 (one step after the featured)
      act(() => vi.advanceTimersByTime(2 * REVEAL.step + REVEAL.ms - (REVEAL.step + REVEAL.ms) - 1))
      expect(pulsed()).toEqual(['r2-feat'])
      act(() => vi.advanceTimersByTime(1))
      expect(pulsed()).toEqual(['r2-feat', 'r2-card'])
    })

    it('a line still waiting for its reveal: its cards pulse only after the reveal has landed them', () => {
      vi.useFakeTimers()
      const { row, node, pulsed } = renderPage()
      act(() => reach(node('r3')))
      act(() => see([row('r3').querySelector('#r3-feat')!]))
      // still hidden (armed): no pulse while it waits (under the 1.5s no-IntersectionObserver fallback)
      act(() => vi.advanceTimersByTime(1000))
      expect(pulsed()).toEqual([])
      rowIO()!.fire([{ target: row('r3'), isIntersecting: true }])
      act(() => vi.advanceTimersByTime(REVEAL.step + REVEAL.ms - 1))
      expect(pulsed()).toEqual([])
      act(() => vi.advanceTimersByTime(1))
      expect(pulsed()).toEqual(['r3-feat'])
    })

    it('lines lit at mount arm once the hero wave has ended (WAVE_END_MS after load)', () => {
      vi.useFakeTimers()
      vi.spyOn(performance, 'now').mockReturnValue(1000)
      const { row, pulsed } = renderPage()
      expect(cardIO()).toBeUndefined()
      act(() => vi.advanceTimersByTime(WAVE_END_MS - 1000 - 1))
      expect(cardIO()).toBeUndefined()
      act(() => vi.advanceTimersByTime(1))
      expect(cardIO()!.observed.map((e) => e.id)).toEqual(['r1-feat', 'r1-card'])
      act(() => see([row('r1').querySelector('#r1-card')!]))
      expect(pulsed()).toEqual(['r1-card'])
    })

    it('stale data (the newest check over 12 hours old): no pulse at all', () => {
      vi.useFakeTimers()
      vi.setSystemTime(Date.parse('2026-12-20T12:00:00Z'))
      const { node, pulsed } = renderPage({ latest: '2026-12-19T11:59:00Z' })
      act(() => vi.advanceTimersByTime(WAVE_END_MS + 1000))
      act(() => reach(node('r2')))
      expect(cardIO()).toBeUndefined()
      expect(pulsed()).toEqual([])
    })

    it('reduced motion switched on before a pending pulse: it never fires', () => {
      vi.useFakeTimers()
      const { row, node, pulsed } = renderPage()
      rowIO()!.fire([{ target: row('r2'), isIntersecting: true }])
      act(() => reach(node('r2')))
      act(() => see([row('r2').querySelector('#r2-feat')!]))
      reduced = true
      act(() => mqListeners.forEach((fn) => fn()))
      act(() => vi.advanceTimersByTime(2000))
      expect(pulsed()).toEqual([])
    })
  })
})
