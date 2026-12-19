import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { axe } from 'jest-axe'
import { systemsContentSchema } from '@/lib/validations/content'
import HeroArc, { type ArcSystem } from './HeroArc'
import { CONTACT_SENT_EVENT } from './motion'

const status = systemsContentSchema.parse({ heading: 'Systems', subtitle: 's' }).status
const copy = {
  label: 'DxT systems. Arrow keys move between systems.',
  focusText: '{desc}. Press Enter to show it in the Systems list.',
  status,
}
const now = Date.now()
const ago = (min: number) => new Date(now - min * 60_000).toISOString()

const systems: ArcSystem[] = [
  { id: 'a1', name: 'SLS', status: 'coming_soon', description: 'Speech services', lastCheckedAt: null },
  { id: 'a2', name: 'TINEDY', status: 'online', description: 'Task and calendar management', lastCheckedAt: ago(2) },
  { id: 'a3', name: 'QERP', status: 'offline', description: 'Resource planning', lastCheckedAt: ago(5) },
  { id: 'a4', name: 'VOCA', status: null, description: '', lastCheckedAt: null },
]

function renderArc(list: ArcSystem[] = systems) {
  return render(
    <main>
      <HeroArc systems={list} copy={copy} renderedAt={now}>
        <h1 id="hero-title">One portal</h1>
        <form aria-label="Talk">
          <input id="h-name" aria-label="Name" />
        </form>
      </HeroArc>
      <section id="systems">systems</section>
    </main>,
  )
}

const toolbar = () => screen.getByRole('toolbar', { name: copy.label })
const nodes = () => within(toolbar()).getAllByRole('button')
const tips = (c: HTMLElement) => Array.from(c.querySelectorAll('.tip')).map((t) => t.textContent)

function setReducedMotion(reduce: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: reduce && q.includes('reduce'),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

beforeEach(() => {
  setReducedMotion(false)
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 })
})
afterEach(() => {
  vi.restoreAllMocks()
  // @ts-expect-error test cleanup of a jsdom gap
  delete window.matchMedia
})

describe('HeroArc', () => {
  it('renders #top, named by the H1, with its server content', () => {
    renderArc()
    const top = screen.getByRole('region', { name: 'One portal' })
    expect(top).toHaveAttribute('id', 'top')
    expect(within(top).getByRole('textbox', { name: 'Name' })).toBeInTheDocument()
  })

  it('places the arc and its nodes with CSS (no px geometry that hydration could move)', () => {
    const { container } = renderArc()
    const layer = container.querySelector<HTMLElement>('.arcl')!
    expect(layer.style.width).toBe('')
    expect(layer.style.marginLeft).toBe('')
    expect(layer.querySelector('rect.arc')).not.toBeNull()
    const ts = Array.from(layer.querySelectorAll<HTMLElement>('.node')).map((n) => {
      expect(n.style.left).toBe('')
      expect(n.style.top).toBe('')
      return Number(n.style.getPropertyValue('--t'))
    })
    // phi = span * t: the first system at one end, the last at the other
    expect(ts.map((t) => t.toFixed(4))).toEqual(['-1.0000', '-0.3333', '0.3333', '1.0000'])
  })

  it('nodes are one toolbar named by hero.arc.label; each name carries the status', () => {
    renderArc()
    expect(nodes().map((b) => b.getAttribute('aria-label'))).toEqual([
      'SLS, Coming soon',
      'TINEDY, Online, checked 2 min ago',
      'QERP, Offline, checked 5 min ago',
      'VOCA, Status unknown',
    ])
  })

  it('never renders a link or URL (the island has none)', () => {
    const { container } = renderArc()
    expect(container.querySelector('#top a')).toBeNull()
    expect(container.querySelector('#top')!.innerHTML).not.toMatch(/https?:/)
  })

  it('roving tabindex: one tab stop, on the first online system; arrows, Home and End move it', () => {
    renderArc()
    const tab = () => nodes().map((b) => b.tabIndex)
    expect(tab()).toEqual([-1, 0, -1, -1])
    act(() => nodes()[1].focus())
    fireEvent.keyDown(nodes()[1], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(nodes()[2])
    expect(tab()).toEqual([-1, -1, 0, -1])
    fireEvent.keyDown(nodes()[2], { key: 'End' })
    expect(document.activeElement).toBe(nodes()[3])
    fireEvent.keyDown(nodes()[3], { key: 'ArrowRight' }) // wraps
    expect(document.activeElement).toBe(nodes()[0])
    fireEvent.keyDown(nodes()[0], { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(nodes()[3])
    fireEvent.keyDown(nodes()[3], { key: 'Home' })
    expect(document.activeElement).toBe(nodes()[0])
  })

  it('labels: online/offline names show; a hovered node adds its description; Escape dismisses', () => {
    const { container } = renderArc()
    expect(tips(container)).toEqual(['TINEDY', 'QERP, offline'])
    fireEvent.pointerEnter(nodes()[0], { pointerType: 'mouse' })
    expect(tips(container)).toEqual(['SLS, coming soonSpeech services', 'TINEDY', 'QERP, offline'])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(tips(container)).toEqual(['TINEDY', 'QERP, offline'])
  })

  it('keyboard focus shows the label and announces the description politely', () => {
    // jsdom never matches :focus-visible; a real Tab does
    const matches = Element.prototype.matches
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, sel: string) {
      return sel === ':focus-visible' ? true : matches.call(this, sel)
    })
    const { container } = renderArc()
    act(() => nodes()[0].focus())
    expect(container.querySelector('#top p[aria-live="polite"]')).toHaveTextContent(
      'Speech services. Press Enter to show it in the Systems list.',
    )
    expect(tips(container)[0]).toBe('SLS, coming soonSpeech services')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(container.querySelector('#top p[aria-live="polite"]')).toHaveTextContent('')
  })

  it('a mouse click that focuses a node stays silent', () => {
    const { container } = renderArc()
    act(() => nodes()[0].focus())
    expect(container.querySelector('#top p[aria-live="polite"]')).toHaveTextContent('')
  })

  it('touch: the first tap shows the label, a tap elsewhere closes it, a second tap activates', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 0
    })
    const { container } = renderArc()
    const sls = nodes()[0]
    fireEvent.pointerDown(sls, { pointerType: 'touch' })
    fireEvent.click(sls)
    expect(tips(container)[0]).toBe('SLS, coming soonSpeech services')
    expect(scroll).not.toHaveBeenCalled()
    fireEvent.pointerDown(document.body, { pointerType: 'touch' })
    expect(tips(container)).toEqual(['TINEDY', 'QERP, offline'])
    fireEvent.pointerDown(sls, { pointerType: 'touch' })
    fireEvent.click(sls)
    fireEvent.pointerDown(sls, { pointerType: 'touch' })
    fireEvent.click(sls)
    // no #sy-a1 card yet: the Systems section
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(scroll.mock.contexts[0]).toBe(document.getElementById('systems'))
    raf.mockRestore()
  })

  it('activating a node moves focus to its card and highlights it (reduced motion: an instant jump)', () => {
    setReducedMotion(true)
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 0
    })
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    renderArc()
    const card = document.createElement('div')
    card.id = 'sy-a2'
    card.tabIndex = -1
    document.getElementById('systems')!.appendChild(card)
    fireEvent.click(nodes()[1])
    expect(document.activeElement).toBe(card)
    expect(card).toHaveClass('hl')
    expect(scroll.mock.contexts[0]).toBe(card)
    raf.mockRestore()
  })

  it('with motion, focus is on the card before the light flies (so ScrollMotion reveals an armed row first)', () => {
    const frames: FrameRequestCallback[] = []
    const focusAt: (Element | null)[] = []
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb)
      focusAt.push(document.activeElement)
      return frames.length
    })
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    renderArc()
    const card = document.createElement('div')
    card.id = 'sy-a2'
    card.tabIndex = -1
    document.getElementById('systems')!.appendChild(card)
    frames.length = 0
    focusAt.length = 0
    fireEvent.click(nodes()[1])
    // pick waits a frame; then the flight requests its first frame
    expect(frames).toHaveLength(1)
    act(() => frames.shift()!(0))
    expect(frames).toHaveLength(1)
    expect(focusAt[1]).toBe(card)
    // the flight, not the reduced-motion jump: the highlight waits for the landing
    expect(scroll).not.toHaveBeenCalled()
    expect(card).not.toHaveClass('hl')
    raf.mockRestore()
  })

  describe('light runs (Web Animations)', () => {
    let animate: ReturnType<typeof vi.fn>
    beforeEach(() => {
      animate = vi.fn(() => ({ onfinish: null, cancel: vi.fn(), pause: vi.fn(), effect: null }))
      Element.prototype.animate = animate as unknown as Element['animate']
      ;(SVGElement.prototype as unknown as { getTotalLength: () => number }).getTotalLength = () => 1200
    })
    afterEach(() => {
      // @ts-expect-error jsdom has no WAAPI
      delete Element.prototype.animate
      // @ts-expect-error nor SVG geometry
      delete SVGElement.prototype.getTotalLength
    })

    it('the hero form sent (dx:sent, source hero) runs a light on the arc', () => {
      renderArc()
      const form = screen.getByRole('form', { name: 'Talk' })
      act(() => {
        form.dispatchEvent(new CustomEvent(CONTACT_SENT_EVENT, { bubbles: true, detail: { source: 'closing' } }))
      })
      expect(animate).not.toHaveBeenCalled()
      act(() => {
        form.dispatchEvent(new CustomEvent(CONTACT_SENT_EVENT, { bubbles: true, detail: { source: 'hero' } }))
      })
      // the light on the sweep group, plus one ping per online halo
      expect(animate).toHaveBeenCalledTimes(2)
    })

    it('reduced motion: no light, no sweep; the arc stays static and complete', () => {
      setReducedMotion(true)
      vi.useFakeTimers()
      renderArc()
      act(() => {
        screen.getByRole('form', { name: 'Talk' }).dispatchEvent(
          new CustomEvent(CONTACT_SENT_EVENT, { bubbles: true, detail: { source: 'hero' } }),
        )
        vi.advanceTimersByTime(20_000)
      })
      expect(animate).not.toHaveBeenCalled()
      vi.useRealTimers()
    })
  })

  it('a logo that fails to load gives way to its initial tile', () => {
    const { container } = render(
      <HeroArc systems={systems} copy={copy} renderedAt={now}>
        <h1 id="hero-title">One portal</h1>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logos/missing.svg" alt="" data-logo="" className="lg" />
        <span className="lg-tile">T</span>
      </HeroArc>,
    )
    const img = container.querySelector('img')!
    expect(img.hidden).toBe(false)
    fireEvent.error(img)
    expect(img.hidden).toBe(true)
  })

  it('has no axe violations', async () => {
    const { container } = renderArc()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('no systems: no toolbar (the arc is decoration)', () => {
    const { container } = renderArc([])
    expect(screen.queryByRole('toolbar')).toBeNull()
    expect(container.querySelector('.arct')).toHaveAttribute('aria-hidden', 'true')
  })

  it('phones: the nodes are plain dots, hidden from assistive tech', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    const { container } = renderArc()
    expect(screen.queryByRole('toolbar')).toBeNull()
    expect(container.querySelectorAll('#top button')).toHaveLength(0)
    expect(container.querySelectorAll('.ndot')).toHaveLength(4)
  })
})
