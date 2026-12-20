import { describe, it, expect } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import HubTip from './HubTip'

function Node() {
  return (
    <div className="dx">
      <span id="d1" hidden>
        Task and calendar management. Press Enter to show it in the Systems list.
      </span>
      <TooltipProvider delayDuration={0}>
        <HubTip
          name="TINEDY"
          word="Online"
          mark="online"
          ringSide="bottom"
          link={{
            href: '#sy-1',
            'data-sys': '1',
            className: 'hub-n st-on',
            'aria-label': 'TINEDY, Online',
            'aria-describedby': 'd1',
          }}
        >
          <span className="lf" aria-hidden="true" />
        </HubTip>
      </TooltipProvider>
      <div id="dx-portal" />
    </div>
  )
}

describe('HubTip', () => {
  it('renders the node link with its own name, description and content', () => {
    render(<Node />)
    const a = screen.getByRole('link', { name: 'TINEDY, Online' })
    expect(a).toHaveAttribute('href', '#sy-1')
    expect(a).toHaveAttribute('data-sys', '1')
    expect(a).toHaveClass('hub-n', 'st-on')
    expect(a.querySelector('.lf')).not.toBeNull()
    expect(a).toHaveAccessibleDescription(
      'Task and calendar management. Press Enter to show it in the Systems list.',
    )
  })

  it('keyboard focus opens the tooltip in #dx-portal: the name, then the status mark and word; the link keeps its description', async () => {
    render(<Node />)
    const a = screen.getByRole('link', { name: 'TINEDY, Online' })
    await act(async () => {
      fireEvent.focus(a)
    })
    const tip = document.querySelector('[data-slot="tooltip-content"]') as HTMLElement
    expect(tip).not.toBeNull()
    expect(tip.closest('#dx-portal')).not.toBeNull()
    expect(tip.querySelector('.hub-tn')).toHaveTextContent('TINEDY')
    expect(tip.querySelector('.hub-ts')).toHaveTextContent('Online')
    expect(tip.querySelector('.tmk.tmk-online')).toHaveAttribute('aria-hidden', 'true')
    // below 1024 (jsdom: no matchMedia) the fan's tooltips open above
    expect(tip).toHaveAttribute('data-side', 'top')
    expect(a).toHaveAttribute('aria-describedby', 'd1')
  })
})
