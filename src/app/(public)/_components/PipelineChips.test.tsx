import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PipelineChips, { activeOf } from './PipelineChips'

function line(names: string[], label = 'In the pipeline') {
  const pid = `pl-${names.join('')}`
  return (
    <PipelineChips>
      <p id={pid}>{label}</p>
      <ul aria-labelledby={pid}>
        {names.map((n) => (
          <li key={n}>
            <button
              type="button"
              id={`sy-${n}`}
              className="chip prs"
              data-on="false"
              aria-label={`${n}, Coming soon`}
              aria-describedby={`sy-${n}-d`}
            >
              <span className="sf">{n}</span>
            </button>
            <span id={`sy-${n}-d`} className="sr">
              {n} description
            </span>
          </li>
        ))}
      </ul>
    </PipelineChips>
  )
}

/** The landing root with its portal, as (public)/layout.tsx renders it */
function Page({ lines = [['SLS', 'ELAS']] }: { lines?: string[][] }) {
  return (
    <div className="dx">
      {lines.map((names) => (
        <div key={names.join('')}>{line(names)}</div>
      ))}
      <button type="button">after</button>
      <div id="dx-portal" />
    </div>
  )
}

/** A finger tap (touch pointer: no hover, so the tap alone pins the chip) */
const tap = (user: ReturnType<typeof userEvent.setup>, target: Element) => user.pointer({ keys: '[TouchA]', target })

const panel = () => document.querySelector<HTMLElement>('.ctip')
const chip = (n: string) => screen.getByRole('button', { name: `${n}, Coming soon` })

afterEach(() => {
  vi.useRealTimers()
})

describe('activeOf', () => {
  it('hover beats focus beats pin; a closed chip shows nothing', () => {
    expect(activeOf({ h: 'a', f: 'b', p: 'c', x: null })).toBe('a')
    expect(activeOf({ h: null, f: 'b', p: 'c', x: null })).toBe('b')
    expect(activeOf({ h: null, f: null, p: 'c', x: null })).toBe('c')
    expect(activeOf({ h: 'a', f: null, p: null, x: 'a' })).toBeNull()
  })
})

describe('PipelineChips (shadcn Popover)', () => {
  it('renders the server chips inside .pipe, closed, with their sr descriptions', () => {
    const { container } = render(<Page />)
    expect(container.querySelector('.pipe > ul')).not.toBeNull()
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
    expect(chip('SLS')).toHaveAccessibleDescription('SLS description')
    expect(chip('SLS')).not.toHaveAttribute('aria-expanded')
    expect(panel()).toBeNull()
  })

  it('keyboard: focus opens the panel in #dx-portal without taking focus; Enter and Escape close it; Tab away resets', async () => {
    const user = userEvent.setup()
    render(<Page />)
    await user.tab()
    expect(chip('SLS')).toHaveFocus()
    expect(chip('SLS')).toHaveAttribute('data-on', 'true')
    const p = panel()!
    expect(p).toHaveTextContent('SLS description')
    // a visual copy of the aria-describedby text: hidden from assistive tech, inside the landing portal
    expect(p).toHaveAttribute('aria-hidden', 'true')
    expect(p.closest('#dx-portal')).not.toBeNull()
    expect(p).toHaveAttribute('data-side', 'bottom')
    expect(p).toHaveAttribute('data-align', 'start')
    expect(chip('SLS')).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
    expect(panel()).toBeNull()

    await user.keyboard('{Enter}')
    expect(chip('SLS')).toHaveAttribute('data-on', 'true')
    await user.keyboard('{Escape}')
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
    expect(panel()).toBeNull()
    expect(chip('SLS')).toHaveFocus()

    await user.tab()
    expect(chip('ELAS')).toHaveFocus()
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
    await user.keyboard('{Enter}')
    expect(chip('ELAS')).toHaveAttribute('data-on', 'true')
    expect(panel()).toHaveTextContent('ELAS description')

    await user.tab()
    expect(chip('ELAS')).toHaveAttribute('data-on', 'false')
    expect(panel()).toBeNull()
  })

  it('tap pins a chip open; a second tap closes it; a tap outside closes it', async () => {
    const user = userEvent.setup()
    render(<Page />)
    await tap(user, chip('ELAS'))
    expect(chip('ELAS')).toHaveAttribute('data-on', 'true')
    expect(panel()).toHaveTextContent('ELAS description')
    await tap(user, chip('ELAS'))
    expect(chip('ELAS')).toHaveAttribute('data-on', 'false')
    await tap(user, chip('ELAS'))
    expect(panel()).toHaveTextContent('ELAS description')
    await tap(user, screen.getByRole('button', { name: 'after' }))
    expect(chip('ELAS')).toHaveAttribute('data-on', 'false')
    expect(panel()).toBeNull()
  })

  it('mouse: hover opens it, a click on the open chip closes it until the pointer leaves', async () => {
    const user = userEvent.setup()
    render(<Page />)
    await user.hover(chip('SLS'))
    expect(panel()).toHaveTextContent('SLS description')
    await user.click(chip('SLS'))
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
  })

  it('mouse hover opens it and leaving closes it after a short delay; touch hover does nothing', () => {
    vi.useFakeTimers()
    render(<Page />)
    fireEvent.pointerOver(chip('SLS'), { pointerType: 'touch' })
    expect(panel()).toBeNull()
    fireEvent.pointerOver(chip('SLS'), { pointerType: 'mouse' })
    expect(panel()).toHaveTextContent('SLS description')
    fireEvent.pointerOut(chip('SLS'), { pointerType: 'mouse' })
    expect(panel()).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(panel()).toBeNull()
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
  })
})

describe('PipelineChips across business lines', () => {
  it('pinning a chip in one line closes the other line (one panel on the page)', async () => {
    const user = userEvent.setup()
    render(<Page lines={[['A'], ['B']]} />)
    await tap(user, chip('A'))
    expect(chip('A')).toHaveAttribute('data-on', 'true')
    await tap(user, chip('B'))
    expect(chip('B')).toHaveAttribute('data-on', 'true')
    expect(chip('A')).toHaveAttribute('data-on', 'false')
    expect(document.querySelectorAll('.ctip')).toHaveLength(1)
    expect(panel()).toHaveTextContent('B description')
  })
})
