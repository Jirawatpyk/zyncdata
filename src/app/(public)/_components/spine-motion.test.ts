import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { hasReducedMotionListener, prefersReducedMotion as motionReduced } from 'motion/react'
import { attachSpine, SPINE_NODE_MARGIN } from './spine-motion'

// ── jsdom stubs: matchMedia, IntersectionObserver, CSS.supports, layout ──

let reduced = false
let viewTimeline = true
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
    this.callback(entries)
  }
}
const nodeIO = () => FakeIO.instances.find((i) => i.options?.rootMargin === SPINE_NODE_MARGIN)
const visIO = () => FakeIO.instances.find((i) => i.options?.rootMargin === '100% 0px')

beforeEach(() => {
  reduced = false
  viewTimeline = true
  mqListeners.clear()
  hasReducedMotionListener.current = false
  motionReduced.current = null
  FakeIO.instances = []
  vi.stubGlobal('IntersectionObserver', FakeIO)
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('reduce') ? reduced : false
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => mqListeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => mqListeners.delete(fn),
  }))
  vi.stubGlobal('CSS', { supports: (q: string) => (q.includes('animation-timeline') ? viewTimeline : true) })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = Number((this as HTMLElement).dataset?.top ?? 0)
    const height = Number((this as HTMLElement).dataset?.h ?? 10)
    return { top, bottom: top + height, left: 0, right: 10, width: 10, height, x: 0, y: top, toJSON() {} } as DOMRect
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

/** A section with the spine and three nodes at 300, 700 and 1400 (jsdom innerHeight 768: line at 499.2) */
function mount({ rm = false, tops = [300, 700, 1400] } = {}) {
  document.body.innerHTML = `<div class="dx${rm ? ' rm' : ''}"><section id="s" data-top="500" data-h="2000">
    <span class="spn"></span><span class="spn-h"></span>
    ${tops.map((t, i) => `<div class="rhead"><span class="spn-n" id="n${i}" data-top="${t}"><i></i></span></div>`).join('')}
  </section></div>`
  const section = document.getElementById('s')!
  const node = (i: number) => document.getElementById(`n${i}`)!
  const off = () => tops.map((_, i) => node(i).classList.contains('off'))
  return { section, node, off }
}

describe('attachSpine', () => {
  it('CSS view timelines: picks .rl; arms only the nodes below the 65vh line and reports the rest as lit at mount', () => {
    const { section, node, off } = mount()
    const atMount = vi.fn()
    attachSpine(section, { start: () => 0, end: () => 2000, atMount })
    expect(section.classList.contains('rl')).toBe(true)
    expect(section.classList.contains('rj')).toBe(false)
    expect(off()).toEqual([false, true, true])
    expect(atMount).toHaveBeenCalledWith([node(0)])
    expect(nodeIO()!.observed).toEqual([node(1), node(2)])
  })

  it('a node lights once when it reaches the line (or anything above it), fires onLit once, and is never re-armed', () => {
    const { section, node, off } = mount()
    const onLit = vi.fn()
    attachSpine(section, { start: () => 0, end: () => 2000, onLit })
    const io = nodeIO()!
    io.fire([{ target: node(1), isIntersecting: false }])
    expect(onLit).not.toHaveBeenCalled()
    // a jump past both nodes: both count as reached (the observer's top margin is huge)
    io.fire([
      { target: node(1), isIntersecting: true },
      { target: node(2), isIntersecting: true },
    ])
    expect(off()).toEqual([false, false, false])
    expect(onLit.mock.calls.map(([n]) => n)).toEqual([node(1), node(2)])
    expect(io.observed).toEqual([])
    // scrolling back up never darkens or re-fires a node
    io.fire([{ target: node(1), isIntersecting: false }])
    io.fire([{ target: node(1), isIntersecting: true }])
    expect(off()).toEqual([false, false, false])
    expect(onLit).toHaveBeenCalledTimes(2)
  })

  it('a node already painted on screen goes dark without its fade (.spn-q for two frames)', () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb))
    const { section } = mount({ tops: [300, 700] })
    attachSpine(section, { start: () => 0, end: () => 2000 })
    expect(section.classList.contains('spn-q')).toBe(true)
    frames.shift()!(0)
    expect(section.classList.contains('spn-q')).toBe(true)
    frames.shift()!(0)
    expect(section.classList.contains('spn-q')).toBe(false)
  })

  it('nodes armed below the viewport need no quiet switch', () => {
    const { section } = mount({ tops: [300, 900] })
    attachSpine(section, { start: () => 0, end: () => 2000 })
    expect(section.classList.contains('spn-q')).toBe(false)
  })

  it('without view timelines: .rj, the line and head follow a rAF-throttled progress only while near', () => {
    viewTimeline = false
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 0
    })
    const { section } = mount({ tops: [300, 900, 1400] })
    attachSpine(section, { start: () => 100, end: () => 2000 })
    expect(section.classList.contains('rj')).toBe(true)
    const line = section.querySelector<HTMLElement>('.spn')!
    const head = section.querySelector<HTMLElement>('.spn-h')!
    window.dispatchEvent(new Event('scroll'))
    expect(raf).not.toHaveBeenCalled()
    // near: the 65% line (499.2) is above the line's start (500 + 100): progress 0
    visIO()!.fire([{ target: section, isIntersecting: true }])
    expect(line.style.transform).toBe('scaleY(0.0000)')
    expect(head.style.transform).toBe('translateY(-100.00%)')
    section.dataset.top = '-500' // (499.2 + 500 - 100) / (2000 - 100)
    window.dispatchEvent(new Event('scroll'))
    expect(line.style.transform).toBe('scaleY(0.4733)')
    expect(head.style.transform).toBe('translateY(-52.67%)')
    expect(head.style.opacity).toBe('')
    // the last 24px: the head fades out for the next segment's head
    section.dataset.top = '-1450' // 1849.2 of 1900px: 50.8px to go, still whole
    window.dispatchEvent(new Event('scroll'))
    expect(head.style.opacity).toBe('')
    section.dataset.top = '-1488.8' // 1888 of 1900: 12px to go
    window.dispatchEvent(new Event('scroll'))
    expect(Number(head.style.opacity)).toBeCloseTo(0.5, 2)
  })

  it('headIn (a continuing segment): its head fades in over its first 24px and out over its last', () => {
    viewTimeline = false
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 0
    })
    const { section } = mount({ tops: [1400] })
    attachSpine(section, { start: () => 0, end: () => 1000, headIn: true })
    const head = section.querySelector<HTMLElement>(':scope > .spn-h')!
    visIO()!.fire([{ target: section, isIntersecting: true }])
    // progress 0 (the section's top below the 65% line): invisible, no dot waiting at the seam
    expect(head.style.opacity).toBe('0')
    section.dataset.top = '487.2' // 12px into the 1000px segment
    window.dispatchEvent(new Event('scroll'))
    expect(Number(head.style.opacity)).toBeCloseTo(0.5, 2)
    section.dataset.top = '0' // halfway
    window.dispatchEvent(new Event('scroll'))
    expect(head.style.opacity).toBe('')
    section.dataset.top = '-494.8' // 6px from the end: fading into the node
    window.dispatchEvent(new Event('scroll'))
    expect(Number(head.style.opacity)).toBeCloseTo(0.25, 2)
  })

  it('reduced motion: no mode, nothing armed, every node lit and reported lit at mount', () => {
    reduced = true
    const { section, off } = mount()
    const atMount = vi.fn()
    attachSpine(section, { start: () => 0, end: () => 2000, atMount })
    expect(section.className).toBe('')
    expect(off()).toEqual([false, false, false])
    expect(nodeIO()).toBeUndefined()
    expect(atMount.mock.calls[0][0]).toHaveLength(3)
  })

  it('the .dx.rm motion switch behaves like reduced motion', () => {
    const { section, off } = mount({ rm: true })
    attachSpine(section, { start: () => 0, end: () => 2000 })
    expect(section.className).toBe('')
    expect(off()).toEqual([false, false, false])
  })

  it('reduced motion switched on mid-session: line static, every node lit; switched off: lit nodes stay lit', () => {
    viewTimeline = false
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 0
    })
    const { section, off } = mount()
    attachSpine(section, { start: () => 0, end: () => 2000 })
    visIO()!.fire([{ target: section, isIntersecting: true }])
    expect(section.querySelector<HTMLElement>('.spn')!.style.transform).not.toBe('')
    reduced = true
    mqListeners.forEach((fn) => fn())
    expect(section.classList.contains('rj')).toBe(false)
    expect(section.querySelector<HTMLElement>('.spn')!.style.transform).toBe('')
    expect(off()).toEqual([false, false, false])
    reduced = false
    mqListeners.forEach((fn) => fn())
    expect(section.classList.contains('rj')).toBe(true)
    expect(off()).toEqual([false, false, false])
  })

  it('no IntersectionObserver: nothing is armed (every node lit)', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    const { section, off } = mount()
    attachSpine(section, { start: () => 0, end: () => 2000 })
    expect(off()).toEqual([false, false, false])
  })

  it('cleanup restores the complete static state', () => {
    const { section, off } = mount()
    const detach = attachSpine(section, { start: () => 0, end: () => 2000 })
    expect(off()).toEqual([false, true, true])
    detach()
    expect(section.className).toBe('')
    expect(off()).toEqual([false, false, false])
    expect(mqListeners.size).toBe(1) // Motion's own listener only
  })
})
