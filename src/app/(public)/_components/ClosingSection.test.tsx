import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { axe } from 'jest-axe'
import { contactContentSchema } from '@/lib/validations/content'
import ClosingSection from './ClosingSection'

vi.mock('@/lib/actions/contact', () => ({ submitContactAction: vi.fn() }))

const contact = contactContentSchema.parse({})

// ContactSpine's calm check watches the node (Motion's useInView); jsdom has no IntersectionObserver
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    },
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ClosingSection', () => {
  it('renders #contact, named by its heading, with the lead and the closing form', () => {
    const { container } = render(<ClosingSection contact={contact} />)
    const section = screen.getByRole('region', { name: 'Contact DxT' })
    expect(section).toHaveAttribute('id', 'contact')
    expect(screen.getByRole('heading', { level: 2, name: 'Contact DxT' })).toHaveAttribute('id', 'contact-h')
    expect(screen.getByText(contact.lead)).toBeInTheDocument()
    // the closing variant of the shared form: c- ids, labelled by the section heading
    expect(container.querySelector('form')).toHaveAttribute('aria-labelledby', 'contact-h')
    expect(container.querySelector('#c-name')).toBeInTheDocument()
    expect(container.querySelector('input[name=source]')).toHaveValue('closing')
    // the page's only form, on the dark closing band: no bowl; the band is not a light surface
    // (its text takes the dark recipe), the form keeps its own light slot inside it
    expect(container.querySelectorAll('form')).toHaveLength(1)
    expect(container.querySelector('.cpanel, .bowl, .cpdots')).toBeNull()
    expect(section).toHaveClass('csec')
    expect(section).not.toHaveClass('light')
    expect(container.querySelector('form')!.closest('.light')).toHaveClass('fslot-c')
  })

  it('the spine ends here: one line, one head and the DxT end node, all decorative and complete', () => {
    const { container } = render(<ClosingSection contact={contact} />)
    const section = container.querySelector('#contact')!
    expect(section.querySelectorAll(':scope > .spn')).toHaveLength(1)
    expect(section.querySelectorAll(':scope > .spn-h')).toHaveLength(1)
    const node = section.querySelector(':scope > .spn-end')!
    expect(node).toHaveAttribute('aria-hidden', 'true')
    // the hub core's recipe: the DxT wordmark, lit (never .off before the spine motion arms it)
    expect(node.querySelector('svg.wm')).toBeInTheDocument()
    expect(node).not.toHaveClass('off')
    for (const el of section.querySelectorAll(':scope > :is(.spn, .spn-h)')) {
      expect(el).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('reading and Tab order: heading, lead, the form, then the email line (heading to Name is one Tab)', () => {
    const { container } = render(<ClosingSection contact={contact} contactEmail="hello@dxt.example" />)
    const cin = container.querySelector('.cwrap > .cin')!
    const kids = Array.from(cin.children)
    expect(kids.map((k) => k.className.split(' ').find((c) => ['cintro', 'fslot-c', 'cmail'].includes(c)))).toEqual([
      'cintro',
      'fslot-c',
      'cmail',
    ])
    const intro = kids[0]
    expect(intro.querySelector('h2#contact-h')).toBeInTheDocument()
    expect(intro.querySelector('.clead')).toBeInTheDocument()
    // nothing focusable between the heading and the form's first field
    const focusables = Array.from(container.querySelectorAll<HTMLElement>('a, input:not([type=hidden]), textarea, button'))
      .filter((el) => el.tabIndex >= 0 && !el.closest('[hidden]'))
    expect(focusables[0]).toHaveAttribute('id', 'c-name')
  })

  it('the heading is a focus target (tabIndex -1) for the hero\'s "Talk to DxT", not a tab stop', () => {
    render(<ClosingSection contact={contact} />)
    const h2 = screen.getByRole('heading', { level: 2, name: 'Contact DxT' })
    expect(h2).toHaveAttribute('tabindex', '-1')
    h2.focus()
    expect(h2).toHaveFocus()
  })

  it('with a contact email: the "Prefer email?" line links to it', () => {
    render(<ClosingSection contact={contact} contactEmail="hello@dxt.example" />)
    const line = screen.getByText(contact.emailLead).closest('p')!
    expect(within(line).getByRole('link', { name: 'hello@dxt.example' })).toHaveAttribute(
      'href',
      'mailto:hello@dxt.example',
    )
    // on the dark band, outside any light surface: the dark recipe's ink and focus ring
    expect(line).toHaveClass('cmail')
    expect(line.closest('.light')).toBeNull()
  })

  it('without a contact email: no email line', () => {
    render(<ClosingSection contact={contact} contactEmail="  " />)
    expect(screen.queryByText(contact.emailLead)).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('has no axe violations', async () => {
    const { container } = render(
      <main>
        <ClosingSection contact={contact} contactEmail="hello@dxt.example" />
      </main>,
    )
    expect(await axe(container)).toHaveNoViolations()
  })
})
