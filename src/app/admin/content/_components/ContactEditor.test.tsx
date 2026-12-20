import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ContactEditor from './ContactEditor'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockContactContent } from '@/lib/test-utils/mock-factories'
import { useUpdateSection } from '@/lib/admin/mutations/content'
import { CONTACT_CONTENT_DEFAULTS } from '@/lib/validations/content'

vi.mock('@/lib/admin/mutations/content', () => ({
  useUpdateSection: vi.fn(() => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  })),
}))

const Wrapper = createQueryWrapper()

/** Dotted paths of every string leaf in a copy-defaults object */
function leafPaths(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, inner]) =>
    typeof inner === 'object' && inner !== null ? leafPaths(inner, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

function renderEditor(overrides?: Partial<Parameters<typeof ContactEditor>[0]>) {
  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    content: createMockContactContent(),
  }
  return render(<ContactEditor {...defaultProps} {...overrides} />, { wrapper: Wrapper })
}

function mockMutation() {
  const mutateAsync = vi.fn().mockResolvedValue({})
  vi.mocked(useUpdateSection).mockReturnValue({
    mutateAsync,
    isPending: false,
  } as unknown as ReturnType<typeof useUpdateSection>)
  return mutateAsync
}

describe('ContactEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the section, form, sent-state and error copy', () => {
    renderEditor()

    expect(screen.getByTestId('contact-heading-input')).toHaveValue('Contact DxT')
    // the hero form is gone: its heading is not edited (kept in the schema and on save)
    expect(screen.queryByTestId('contact-form-heading-input')).not.toBeInTheDocument()
    expect(screen.getByTestId('contact-form-submit-input')).toHaveValue('Send to DxT')
    expect(screen.getByTestId('contact-form-sentTitle-input')).toHaveValue('Thanks, {name}.')
    expect(screen.getByTestId('contact-form-rateLimitedNoEmail-input')).toHaveValue(
      "You've sent several messages in a short time. Wait a few minutes and try again.",
    )
    expect(screen.getByTestId('contact-form-errors-emailFormat-input')).toHaveValue('Enter an email like name@company.com.')
  })

  it('shows the facts DxT has not supplied yet as empty, visible fields', () => {
    renderEditor()

    expect(screen.getByTestId('contact-replyTime-input')).toHaveValue('')
    expect(screen.getByTestId('contact-privacyUrl-input')).toHaveValue('')
    expect(screen.getByTestId('contact-form-privacyLinkText-input')).toHaveValue('')
    expect(screen.getByTestId('contact-group-facts').tagName).toBe('FIELDSET')
  })

  it('lists the placeholders a sentence must keep', () => {
    renderEditor()

    expect(screen.getByTestId('contact-form-sentBody-input')).toHaveAccessibleDescription(
      'Keep {email}, {replyTime}: filled in on the page.',
    )
    expect(screen.getByTestId('contact-form-error-input')).toHaveAccessibleDescription(
      'Keep {contact}: filled in on the page.',
    )
  })

  it('rejects a privacy URL that is not https', async () => {
    const mutateAsync = mockMutation()
    const user = userEvent.setup()
    renderEditor()

    await user.type(screen.getByTestId('contact-privacyUrl-input'), 'http://dxt.example/privacy')
    await user.click(screen.getByTestId('contact-submit-button'))

    await waitFor(() => {
      expect(screen.getByText('Enter a full https:// URL, or leave it empty')).toBeInTheDocument()
    })
    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('saves the facts and keeps every untouched field', async () => {
    const mutateAsync = mockMutation()
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const content = createMockContactContent()
    renderEditor({ content, onOpenChange })

    await user.type(screen.getByTestId('contact-replyTime-input'), '2 working days')
    await user.type(screen.getByTestId('contact-privacyUrl-input'), 'https://dxt.example/privacy')
    await user.click(screen.getByTestId('contact-submit-button'))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        section: 'contact',
        content: {
          ...content,
          replyTime: '2 working days',
          privacyUrl: 'https://dxt.example/privacy',
        },
      })
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('keeps a stored form heading on save though it has no input (the hero form is gone)', async () => {
    const mutateAsync = mockMutation()
    const user = userEvent.setup()
    const base = createMockContactContent()
    const content = { ...base, form: { ...base.form, heading: 'Write to us' } }
    renderEditor({ content })

    await user.type(screen.getByTestId('contact-replyTime-input'), '2 working days')
    await user.click(screen.getByTestId('contact-submit-button'))

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
    const saved = mutateAsync.mock.calls[0][0].content as typeof content
    expect(saved.form.heading).toBe('Write to us')
    expect(saved.replyTime).toBe('2 working days')
  })

  it('calls onOpenChange(false) when cancel is clicked', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderEditor({ onOpenChange })

    await user.click(screen.getByTestId('contact-cancel-button'))

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('renders an input for every CMS copy field', () => {
    renderEditor()

    for (const path of leafPaths(CONTACT_CONTENT_DEFAULTS)) {
      // form.heading named the hero's form, which is gone: kept in the schema, not edited
      if (path === 'form.heading') continue
      expect(screen.getByTestId(`contact-${path.replaceAll('.', '-')}-input`)).toBeInTheDocument()
    }
  })
})
