import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PipelineChips, { activeOf } from './PipelineChips'

function Chips() {
  return (
    <div>
      <PipelineChips>
        <p id="pl-x">In the pipeline</p>
        <ul aria-labelledby="pl-x">
          {['SLS', 'ELAS'].map((n) => (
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
      <button type="button">after</button>
    </div>
  )
}

const panel = (container: HTMLElement) => container.querySelector('.ctip')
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

describe('PipelineChips', () => {
  it('renders the server chips inside .pipe, closed', () => {
    const { container } = render(<Chips />)
    expect(container.querySelector('.pipe > ul')).not.toBeNull()
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
    expect(panel(container)).toBeNull()
  })

  it('keyboard: focus opens the description, Enter closes it, Escape closes it, Tab away resets', async () => {
    const user = userEvent.setup()
    const { container } = render(<Chips />)
    await user.tab()
    expect(chip('SLS')).toHaveFocus()
    expect(chip('SLS')).toHaveAttribute('data-on', 'true')
    expect(chip('SLS')).toHaveAttribute('data-on', 'true')
    expect(panel(container)).toHaveTextContent('SLS description')
    expect(panel(container)).toHaveAttribute('aria-hidden', 'true')

    await user.keyboard('{Enter}')
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
    expect(panel(container)).toBeNull()

    await user.keyboard('{Enter}')
    expect(chip('SLS')).toHaveAttribute('data-on', 'true')
    await user.keyboard('{Escape}')
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')

    await user.tab()
    expect(chip('ELAS')).toHaveFocus()
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
    // (jsdom's :focus-visible does not match after the Escape; Enter opens it either way)
    await user.keyboard('{Enter}')
    expect(chip('ELAS')).toHaveAttribute('data-on', 'true')
    expect(panel(container)).toHaveTextContent('ELAS description')

    await user.tab()
    expect(chip('ELAS')).toHaveAttribute('data-on', 'false')
    expect(panel(container)).toBeNull()
  })

  it('click pins a chip open; a second click closes it', () => {
    const { container } = render(<Chips />)
    fireEvent.click(chip('ELAS'))
    expect(chip('ELAS')).toHaveAttribute('data-on', 'true')
    expect(panel(container)).toHaveTextContent('ELAS description')
    fireEvent.click(chip('ELAS'))
    expect(chip('ELAS')).toHaveAttribute('data-on', 'false')
  })

  it('mouse hover opens it and leaving closes it after a short delay; touch hover does nothing', () => {
    vi.useFakeTimers()
    const { container } = render(<Chips />)
    fireEvent.pointerEnter(chip('SLS'), { pointerType: 'touch' })
    expect(panel(container)).toBeNull()
    fireEvent.pointerEnter(chip('SLS'), { pointerType: 'mouse' })
    expect(panel(container)).toHaveTextContent('SLS description')
    fireEvent.pointerLeave(chip('SLS'), { pointerType: 'mouse' })
    expect(panel(container)).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(panel(container)).toBeNull()
    expect(chip('SLS')).toHaveAttribute('data-on', 'false')
  })
})

describe('PipelineChips across business lines', () => {
  it('pinning a chip in one line unpins the other line (one description on the page)', () => {
    const line = (names: string[]) => (
      <PipelineChips>
        <ul>
          {names.map((n) => (
            <li key={n}>
              <button type="button" id={`sy-${n}`} className="chip" aria-label={`${n}, Coming soon`} aria-describedby={`sy-${n}-d`}>
                {n}
              </button>
              <span id={`sy-${n}-d`}>{n} description</span>
            </li>
          ))}
        </ul>
      </PipelineChips>
    )
    const { container } = render(
      <>
        {line(['A'])}
        {line(['B'])}
      </>,
    )
    fireEvent.click(chip('A'))
    expect(chip('A')).toHaveAttribute('data-on', 'true')
    fireEvent.click(chip('B'))
    expect(chip('B')).toHaveAttribute('data-on', 'true')
    expect(chip('A')).toHaveAttribute('data-on', 'false')
    expect(container.querySelectorAll('.ctip')).toHaveLength(1)
  })
})
