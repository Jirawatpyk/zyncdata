import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render } from '@testing-library/react'
import { hasReducedMotionListener, prefersReducedMotion as motionReduced } from 'motion/react'
import ContactSpine, { SEND_LIGHT_MS, SEND_LIGHT_PX, SEND_PULSE_AT_MS } from './ContactSpine'
import { CONTACT_SENT_EVENT, SEND_PULSE } from './motion'
import { attachSpine } from './spine-motion'

vi.mock('./spine-motion', () => ({ attachSpine: vi.fn(() => vi.fn()) }))

let visible = true
let reduced = false
class IO {
  constructor(private cb: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.cb(
      [{ target, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    )
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

beforeEach(() => {
  visible = true
  reduced = false
  hasReducedMotionListener.current = false
  motionReduced.current = null
  vi.useFakeTimers()
  vi.stubGlobal('IntersectionObserver', IO)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') ? reduced : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.mocked(attachSpine).mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The Contact section as ClosingSection renders it */
function mount({ rm = false } = {}) {
  const utils = render(
    <div className={rm ? 'dx rm' : 'dx'}>
      <section id="contact">
        <span className="spn" />
        <span className="spn-h" />
        <ContactSpine>
          <svg className="wm" />
        </ContactSpine>
        <div id="slot" />
      </section>
    </div>,
  )
  const section = utils.container.querySelector<HTMLElement>('#contact')!
  const node = section.querySelector<HTMLElement>('.spn-end')!
  // jsdom has no layout: the node's place in the section (112px down, 48px)
  Object.defineProperty(node, 'offsetTop', { value: 112, configurable: true })
  Object.defineProperty(node, 'offsetHeight', { value: 48, configurable: true })
  // useCalm checks for .rm after a 0ms timeout
  act(() => {
    vi.advanceTimersByTime(1)
  })
  const send = (source = 'closing') =>
    act(() => {
      section
        .querySelector('#slot')!
        .dispatchEvent(new CustomEvent(CONTACT_SENT_EVENT, { bubbles: true, detail: { source } }))
    })
  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms)
    })
  const lights = () => section.querySelectorAll('.spn-light').length
  const pulses = () => section.querySelectorAll('.spn-pulse').length
  return { ...utils, section, node, send, tick, lights, pulses }
}

describe('ContactSpine', () => {
  it('takes no data: only the node\'s children (the wordmark)', () => {
    expect(Object.keys({ children: null } satisfies Parameters<typeof ContactSpine>[0])).toEqual(['children'])
  })

  it('renders the DxT end node complete and lit: decorative, its light layer and the wordmark', () => {
    const { node } = mount()
    expect(node).toHaveAttribute('aria-hidden', 'true')
    expect(node.classList.contains('off')).toBe(false)
    expect(node.querySelector(':scope > i')).toBeInTheDocument()
    expect(node.querySelector(':scope > svg.wm')).toBeInTheDocument()
  })

  it('attaches the spine to #contact: from the section top to the node centre, its head taking over at the seam', () => {
    const { section, unmount } = mount()
    expect(attachSpine).toHaveBeenCalledTimes(1)
    const [target, opts] = vi.mocked(attachSpine).mock.calls[0]
    expect(target).toBe(section)
    expect(opts.start()).toBe(0)
    expect(opts.end()).toBe(112 + 24)
    expect(opts.headIn).toBe(true)
    const cleanup = vi.mocked(attachSpine).mock.results[0].value as ReturnType<typeof vi.fn>
    unmount()
    expect(cleanup).toHaveBeenCalledTimes(1)
  })

  it('a send: one light down the segment into the node, then one pulse; all gone within 1.6s', () => {
    const { node, send, tick, lights, pulses } = mount()
    node.classList.add('off')
    send()
    expect(lights()).toBe(1)
    expect(pulses()).toBe(0)
    // the signal has arrived: the node is lit
    expect(node.classList.contains('off')).toBe(false)
    tick(SEND_PULSE_AT_MS)
    expect(pulses()).toBe(1)
    expect(node.querySelector('.spn-pulse')).toBeInTheDocument()
    tick(SEND_LIGHT_MS + 100 - SEND_PULSE_AT_MS)
    expect(lights()).toBe(0)
    expect(pulses()).toBe(1)
    tick(SEND_PULSE.ms)
    expect(pulses()).toBe(0)
    expect(SEND_PULSE_AT_MS + SEND_PULSE.ms + 100).toBeLessThanOrEqual(1600)
    // never replays on its own
    tick(10_000)
    expect(lights() + pulses()).toBe(0)
  })

  it('the light is a 40px dash that ends at the node\'s rim', () => {
    expect(SEND_LIGHT_PX).toBe(40)
    expect(SEND_LIGHT_MS).toBe(700)
  })

  it('a second send restarts it: never two lights or two pulses at once', () => {
    const { send, tick, lights, pulses } = mount()
    send()
    tick(600)
    expect(pulses()).toBe(1)
    send()
    expect(lights()).toBe(1)
    expect(pulses()).toBe(0)
    tick(SEND_PULSE_AT_MS)
    expect(pulses()).toBe(1)
    tick(2000)
    expect(lights() + pulses()).toBe(0)
  })

  it('ignores any other source', () => {
    const { send, tick, lights, pulses } = mount()
    send('hero')
    tick(SEND_PULSE_AT_MS)
    expect(lights() + pulses()).toBe(0)
  })

  it('calm: reduced motion mounts nothing', () => {
    reduced = true
    const { send, tick, lights, pulses } = mount()
    send()
    tick(SEND_PULSE_AT_MS)
    expect(lights() + pulses()).toBe(0)
  })

  it('calm: the .rm page mode mounts nothing', () => {
    const { send, tick, lights, pulses } = mount({ rm: true })
    send()
    tick(SEND_PULSE_AT_MS)
    expect(lights() + pulses()).toBe(0)
  })

  it('calm: the node off screen mounts nothing', () => {
    visible = false
    const { send, tick, lights, pulses } = mount()
    send()
    tick(SEND_PULSE_AT_MS)
    expect(lights() + pulses()).toBe(0)
  })
})
