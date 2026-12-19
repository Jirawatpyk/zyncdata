import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { axe } from 'jest-axe'
import { contactContentSchema } from '@/lib/validations/content'
import ClosingSection from './ClosingSection'

vi.mock('@/lib/actions/contact', () => ({ submitContactAction: vi.fn() }))

const contact = contactContentSchema.parse({})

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
    // the bowl panel
    expect(container.querySelector('.cpanel svg.bowl')).toHaveAttribute('aria-hidden', 'true')
  })

  it('with a contact email: the "Prefer email?" line links to it', () => {
    render(<ClosingSection contact={contact} contactEmail="hello@dxt.example" />)
    const line = screen.getByText(contact.emailLead).closest('p')!
    expect(within(line).getByRole('link', { name: 'hello@dxt.example' })).toHaveAttribute(
      'href',
      'mailto:hello@dxt.example',
    )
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
