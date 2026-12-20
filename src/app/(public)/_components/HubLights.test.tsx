import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render } from '@testing-library/react'
import HubLights, { HUB_IN_MS, LIGHT_MS, WAVE_END_MS, WAVE_START_MS, wavePlan } from './HubLights'
import { trimBeam } from './hub-layout'
import { CONTACT_SENT_EVENT } from './motion'

class VisibleIO {
  constructor(private cb: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.cb(
      [{ target, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    )
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

const NOW = Date.parse('2026-12-19T12:00:00Z')
const FRESH = '2026-12-19T11:58:00Z'
const OLD = '2026-12-18T20:00:00Z' // 16h before NOW: stale

/** The hub as HeroHub renders it (phone band: jsdom has no matchMedia) */
function Hub({ latestAt = FRESH }: { latestAt?: string | null }) {
  return (
    <section id="top">
      <div className="hub">
        <svg className="hub-svg hub-svg-m">
          <path className="hb st-on" data-beam="a" d="M10 10L250 246" />
          <path className="hb st-off" data-beam="x" d="M20 20L250 246" />
          <path className="hb st-on" data-beam="b" d="M30 30L250 246" />
          <path className="hb st-unk" data-beam="u" d="M40 40L250 246" />
        </svg>
        <HubLights latestAt={latestAt} />
        <div role="toolbar">
          <a className="hub-n st-on" href="#sy-a" data-sys="a">
            <span className="lf">A</span>
          </a>
          <a className="hub-n st-off" href="#sy-x" data-sys="x">
            X
          </a>
          <a className="hub-n st-on" href="#sy-b" data-sys="b">
            B
          </a>
        </div>
      </div>
      <form id="hero-form" />
    </section>
  )
}

const lights = (c: HTMLElement) => Array.from(c.querySelectorAll('.hub-light'))
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  vi.stubGlobal('IntersectionObserver', VisibleIO)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  // the hub mounts as the page loads (a later mount is timed from itself: the same, 0)
  vi.spyOn(performance, 'now').mockReturnValue(0)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('HubLights', () => {
  it('no props carry system data: only the latest check time', () => {
    expect(Object.keys({ latestAt: FRESH } satisfies Parameters<typeof HubLights>[0])).toEqual([
      'latestAt',
    ])
  })

  it('wavePlan: starts once the entrance has settled and ends by WAVE_END_MS after load', () => {
    // mounted 300ms after load: first light at 1.6s, 250ms apart at most
    expect(wavePlan(2, 300)).toEqual({ delay: WAVE_START_MS - 300, stagger: 250 })
    // 12 online beams squeeze to fit: the last light ends by WAVE_END_MS
    const p = wavePlan(12, 0)!
    expect(WAVE_START_MS + 11 * p.stagger + LIGHT_MS).toBeLessThanOrEqual(WAVE_END_MS)
    // mounted late: starts at once, still ends in time; too late: no wave
    expect(wavePlan(1, 3000)).toEqual({ delay: 0, stagger: 0 })
    expect(wavePlan(1, WAVE_END_MS - LIGHT_MS + 1)).toBeNull()
    expect(wavePlan(0, 0)).toBeNull()
  })

  it('the entrance wave: each online beam lights once, node -> core, staggered; never offline or unknown', () => {
    const { container } = render(<Hub />)
    tick(0)
    expect(lights(container)).toHaveLength(0)
    tick(WAVE_START_MS)
    expect(lights(container).map((l) => l.getAttribute('data-beam'))).toEqual(['a'])
    const first = lights(container)[0]
    expect(first.getAttribute('d')).toBe('M10 10L250 246')
    expect(first.closest('.hub-fx')).toHaveAttribute('aria-hidden', 'true')
    tick(250)
    expect(lights(container).map((l) => l.getAttribute('data-beam'))).toEqual(['a', 'b'])
    // never on an offline or status-unknown beam
    expect(
      container.querySelector('.hub-light[data-beam="x"], .hub-light[data-beam="u"]'),
    ).toBeNull()
  })

  it('a light runs from the node plate edge to the core rim (measured), so it is seen all its life', () => {
    // phone fan box 500px wide (viewBox 500: 1 unit = 1px), core 56px, nodes 40px
    const sizes = (el: HTMLElement) =>
      el.classList.contains('hub-core') ? 56 : el.classList.contains('hub-n') ? 40 : 0
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return sizes(this)
    })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('hub-box') ? 500 : 0
    })
    const { container } = render(
      <section id="top">
        <div className="hub">
          <div className="hub-box">
            <svg className="hub-svg hub-svg-m">
              <path className="hb st-on" data-beam="a" d="M10 10L250 246" />
            </svg>
            <HubLights latestAt={FRESH} />
            <div className="hub-core" />
            <a className="hub-n st-on" href="#sy-a" data-sys="a" />
          </div>
        </div>
      </section>,
    )
    tick(0)
    tick(WAVE_START_MS)
    const [l] = lights(container)
    expect(l.getAttribute('d')).toBe(trimBeam('M10 10L250 246', 20, 28))
    expect(l.getAttribute('d')).not.toBe('M10 10L250 246')
  })

  it('nothing moves after the wave: 30s later no light, no pulse, only the stale check left', () => {
    const { container } = render(<Hub />)
    tick(0)
    tick(WAVE_START_MS)
    expect(lights(container)).toHaveLength(1)
    // the wave has ended by WAVE_END_MS after load
    tick(WAVE_END_MS - WAVE_START_MS)
    expect(lights(container)).toHaveLength(0)
    let seen = 0
    for (let t = 0; t < 30_000; t += 100) {
      tick(100)
      seen += lights(container).length + container.querySelectorAll('.hub-pulse').length
    }
    expect(seen).toBe(0)
    // the only timer left is the once-a-minute stale check
    expect(vi.getTimerCount()).toBe(1)
  })

  it('after the wave a beam lights only when its online node is hovered or focused, once', () => {
    const { container } = render(<Hub />)
    const node = (id: string) => container.querySelector(`.hub-n[data-sys="${id}"]`)!
    tick(0)
    tick(10_000)
    expect(lights(container)).toHaveLength(0)
    fireEvent.pointerOver(node('a').querySelector('.lf')!)
    expect(lights(container).map((l) => l.getAttribute('data-beam'))).toEqual(['a'])
    // moving within the node does not light it again
    fireEvent.pointerOver(node('a'))
    expect(lights(container)).toHaveLength(1)
    tick(LIGHT_MS + 100)
    expect(lights(container)).toHaveLength(0)
    // an offline node: no light
    fireEvent.pointerOver(node('x'))
    tick(0)
    expect(lights(container)).toHaveLength(0)
    // keyboard focus on an online node
    fireEvent.focusIn(node('b'))
    expect(lights(container).map((l) => l.getAttribute('data-beam'))).toEqual(['b'])
    tick(LIGHT_MS + 100)
    // and it does not repeat by itself
    tick(30_000)
    expect(lights(container)).toHaveLength(0)
  })

  it('a later mount (a client-side return to the page) times its wave from that mount', () => {
    const first = render(<Hub />)
    tick(HUB_IN_MS)
    first.unmount()
    // a minute after the document load: from the load, far too late for a wave
    vi.mocked(performance.now).mockReturnValue(60_000)
    const { container } = render(<Hub />)
    tick(0)
    tick(WAVE_START_MS)
    expect(lights(container).map((l) => l.getAttribute('data-beam'))).toEqual(['a'])
    tick(WAVE_END_MS - WAVE_START_MS)
    expect(lights(container)).toHaveLength(0)
  })

  it('sets data-in on the hub after the entrance and keeps it (a band change never replays it)', () => {
    const { container, unmount } = render(<Hub />)
    const hub = container.querySelector('.hub')!
    tick(HUB_IN_MS - 1)
    expect(hub).not.toHaveAttribute('data-in')
    tick(1)
    expect(hub).toHaveAttribute('data-in')
    unmount()
    expect(hub).toHaveAttribute('data-in')
  })

  it('stale data: no light (wave or hover), and the hub is marked data-stale (online beams draw like unknown)', () => {
    const { container } = render(<Hub latestAt={OLD} />)
    tick(0)
    expect(container.querySelector('.hub')).toHaveAttribute('data-stale')
    tick(WAVE_START_MS + 5000)
    expect(lights(container)).toHaveLength(0)
    fireEvent.pointerOver(container.querySelector('.hub-n[data-sys="a"]')!)
    tick(0)
    expect(lights(container)).toHaveLength(0)
  })

  it('the hero form sent (dx:sent, hero): one pulse out of the core; the closing form: none', () => {
    const { container } = render(<Hub />)
    tick(0)
    const form = container.querySelector('#hero-form')!
    act(() => {
      form.dispatchEvent(
        new CustomEvent(CONTACT_SENT_EVENT, { bubbles: true, detail: { source: 'closing' } }),
      )
    })
    expect(container.querySelectorAll('.hub-pulse')).toHaveLength(0)
    act(() => {
      form.dispatchEvent(
        new CustomEvent(CONTACT_SENT_EVENT, { bubbles: true, detail: { source: 'hero' } }),
      )
    })
    expect(container.querySelectorAll('.hub-pulse')).toHaveLength(1)
  })

  it('reduced-motion mode (.rm): no light (wave or hover) and no pulse', () => {
    const { container } = render(
      <div className="dx rm">
        <Hub />
      </div>,
    )
    tick(0)
    tick(WAVE_START_MS + 5000)
    expect(lights(container)).toHaveLength(0)
    fireEvent.pointerOver(container.querySelector('.hub-n[data-sys="a"]')!)
    tick(0)
    expect(lights(container)).toHaveLength(0)
    act(() => {
      container
        .querySelector('#hero-form')!
        .dispatchEvent(
          new CustomEvent(CONTACT_SENT_EVENT, { bubbles: true, detail: { source: 'hero' } }),
        )
    })
    expect(container.querySelectorAll('.hub-pulse')).toHaveLength(0)
  })
})
