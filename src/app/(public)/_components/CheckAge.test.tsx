import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import CheckAge from './CheckAge'

const AT = '2026-12-19T12:00:00.000Z'
const at = Date.parse(AT)
const HOUR = 3600_000
const copy = { template: 'last check {t} ago', staleTemplate: 'Last known status, checked {t} ago' }

afterEach(() => vi.useRealTimers())

/** Mount at the visitor's clock `now`, with the server's clock `renderedAt` */
function mountAt(now: number, renderedAt = now, props: Partial<Parameters<typeof CheckAge>[0]> = {}) {
  vi.useFakeTimers({ now })
  const view = render(<CheckAge {...copy} at={AT} renderedAt={renderedAt} {...props} />)
  act(() => {
    vi.advanceTimersByTime(0)
  })
  return view
}

describe('CheckAge', () => {
  it('server render: a <time> with the ISO check time, the server clock text, no title', () => {
    const html = renderToStaticMarkup(<CheckAge {...copy} at="2026-12-19 12:00:00+00" renderedAt={at + 2 * HOUR} />)
    expect(html).toBe('<time dateTime="2026-12-19T12:00:00.000Z">last check 2 hr ago</time>')
  })

  it('sets the absolute time as its title only after mount, and refreshes from the visitor clock', () => {
    const { container } = mountAt(at + 3 * HOUR, at + 2 * HOUR)
    const time = container.querySelector('time')!
    expect(time.getAttribute('datetime')).toBe(AT)
    expect(time.textContent).toBe('last check 3 hr ago')
    expect(time.title).not.toBe('')
  })

  it('swaps to the stale template once the check is more than 12 hours old', () => {
    expect(mountAt(at + 13 * HOUR).container.textContent).toBe('Last known status, checked 13 hr ago')
  })

  it('keeps the live template within 12 hours', () => {
    expect(mountAt(at + HOUR).container.textContent).toBe('last check 1 hr ago')
    expect(mountAt(at + 12 * HOUR).container.textContent).toBe('last check 12 hr ago')
  })

  it('turns stale while open (the minute tick)', () => {
    const { container } = mountAt(at + 12 * HOUR - 30_000)
    expect(container.textContent).toBe('last check 12 hr ago')
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(container.textContent).toBe('Last known status, checked 12 hr ago')
  })

  it('never swaps without a stale template (cards keep their own ages)', () => {
    expect(mountAt(at + 30 * HOUR, at + 30 * HOUR, { staleTemplate: undefined }).container.textContent).toBe('last check 30 hr ago')
  })

  it('renders nothing (no empty <time>) without a valid check time', () => {
    expect(renderToStaticMarkup(<CheckAge {...copy} at="nope" renderedAt={at} />)).toBe('')
  })
})
