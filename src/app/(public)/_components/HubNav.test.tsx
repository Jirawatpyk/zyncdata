import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import HubNav from './HubNav'
import { HL_MS, HL_OUT_MS } from './motion'

/** A hub with four nodes (one hidden in this band), a "+N" link and the cards they point at */
function Page({ cards = true, nav = true }: { cards?: boolean; nav?: boolean }) {
  return (
    <div className="dx">
      <div id="hub" className="hub">
        <svg>
          <path data-beam="a" />
          <path data-beam="b" />
        </svg>
        <div role="toolbar" aria-label="DxT systems">
          <a href="#sy-a" data-sys="a" aria-label="A, Online">
            A
          </a>
          <a href="#sy-b" data-sys="b" aria-label="B, Online">
            B
          </a>
          <a href="#sy-c" data-sys="c" aria-label="C, Offline" className="hidden-here">
            C
          </a>
          <a href="#systems" className="hub-more" aria-label="2 more systems">
            +2
          </a>
        </div>
        {nav && <HubNav hubId="hub" />}
      </div>
      <section id="systems" tabIndex={-1}>
        {cards && (
          <>
            <a id="sy-a" href="/auth/login">
              A card
            </a>
            <div id="sy-b" role="group" tabIndex={-1}>
              B card
            </div>
          </>
        )}
      </section>
    </div>
  )
}

const links = (c: HTMLElement) =>
  Array.from(c.querySelectorAll<HTMLAnchorElement>('[role=toolbar] a'))

beforeEach(() => {
  // jsdom has no layout: a link is "shown" unless it carries .hidden-here (a band hides it)
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    return (this.classList.contains('hidden-here') ? [] : [{}]) as unknown as DOMRectList
  })
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('HubNav', () => {
  it('makes the toolbar one tab stop: the first link shown', () => {
    const { container } = render(<Page />)
    expect(links(container).map((a) => a.tabIndex)).toEqual([0, -1, -1, -1])
  })

  it('arrows, Home and End move focus over the links shown (wrapping, the "+N" included, hidden ones skipped)', () => {
    const { container } = render(<Page />)
    const [a, b, , more] = links(container)
    a.focus()
    fireEvent.keyDown(a, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(b)
    fireEvent.keyDown(b, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(more)
    fireEvent.keyDown(more, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(a)
    fireEvent.keyDown(a, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(more)
    fireEvent.keyDown(more, { key: 'Home' })
    expect(document.activeElement).toBe(a)
    fireEvent.keyDown(a, { key: 'End' })
    expect(document.activeElement).toBe(more)
    // the tab stop follows focus
    expect(links(container).map((x) => x.tabIndex)).toEqual([-1, -1, -1, 0])
  })

  it('click or Enter on a node: centres its card, focuses it and highlights it (then the highlight fades)', () => {
    vi.useFakeTimers()
    const { container } = render(<Page />)
    const b = links(container)[1]
    const card = container.querySelector<HTMLElement>('#sy-b')!
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    b.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)
    expect(card.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
    expect(document.activeElement).toBe(card)
    expect(card).toHaveClass('hl')
    vi.advanceTimersByTime(HL_MS)
    expect(card).toHaveClass('hlo')
    vi.advanceTimersByTime(HL_OUT_MS)
    expect(card).not.toHaveClass('hl')
  })

  it('reduced motion (.rm): the jump is instant', () => {
    const { container } = render(<Page />)
    container.querySelector('.dx')!.classList.add('rm')
    links(container)[0].click()
    expect(container.querySelector('#sy-a')!.scrollIntoView).toHaveBeenCalledWith({
      block: 'center',
      behavior: 'auto',
    })
  })

  it('a card that is missing: goes to the Systems section', () => {
    const { container } = render(<Page cards={false} />)
    links(container)[0].click()
    expect(container.querySelector('#systems')!.scrollIntoView).toHaveBeenCalledWith({
      block: 'start',
      behavior: 'smooth',
    })
  })

  it('the "+N" link and modified clicks stay native', () => {
    const { container } = render(<Page />)
    const [a, , , more] = links(container)
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    more.dispatchEvent(plain)
    expect(plain.defaultPrevented).toBe(false)
    const ctrl = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: true,
    })
    a.dispatchEvent(ctrl)
    expect(ctrl.defaultPrevented).toBe(false)
  })

  it('hover or focus on a node marks its beam hot', () => {
    const { container } = render(<Page />)
    const [a, b] = links(container)
    const beam = (id: string) => container.querySelector(`[data-beam="${id}"]`)!
    fireEvent.pointerOver(a)
    expect(beam('a')).toHaveAttribute('data-hot')
    expect(beam('b')).not.toHaveAttribute('data-hot')
    fireEvent.pointerOut(a, { relatedTarget: document.body })
    expect(beam('a')).not.toHaveAttribute('data-hot')
    b.focus()
    expect(beam('b')).toHaveAttribute('data-hot')
    b.blur()
    expect(beam('b')).not.toHaveAttribute('data-hot')
  })

  it('unmount: back to plain tabbable links', () => {
    const { container, rerender } = render(<Page />)
    rerender(<Page nav={false} />)
    expect(container.querySelector('[role=toolbar] [tabindex]')).toBeNull()
  })
})
