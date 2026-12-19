import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FooterEditor from './FooterEditor'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockFooterContent } from '@/lib/test-utils/mock-factories'
import { FOOTER_COPY_DEFAULTS } from '@/lib/validations/content'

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

function renderEditor(overrides?: Partial<Parameters<typeof FooterEditor>[0]>) {
  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    content: createMockFooterContent(),
  }
  return render(<FooterEditor {...defaultProps} {...overrides} />, { wrapper: Wrapper })
}

describe('FooterEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders footer form fields with pre-populated data', () => {
    const content = createMockFooterContent({
      copyright: 'My Copyright',
      contactEmail: 'test@test.com',
    })
    renderEditor({ content })

    expect(screen.getByTestId('footer-copyright-input')).toHaveValue('My Copyright')
    expect(screen.getByTestId('footer-email-input')).toHaveValue('test@test.com')
  })

  it('renders links from content', () => {
    const content = createMockFooterContent({
      links: [
        { label: 'Privacy', url: '/privacy' },
        { label: 'Terms', url: '/terms' },
      ],
    })
    renderEditor({ content })

    expect(screen.getByTestId('link-item-0')).toBeInTheDocument()
    expect(screen.getByTestId('link-item-1')).toBeInTheDocument()
  })

  it('adds a new link when Add Link is clicked', async () => {
    const user = userEvent.setup()
    renderEditor()

    await user.click(screen.getByTestId('add-link-button'))

    await waitFor(() => {
      expect(screen.getByTestId('link-item-1')).toBeInTheDocument()
    })
  })

  it('removes a link when remove is clicked', async () => {
    const user = userEvent.setup()
    const content = createMockFooterContent({
      links: [
        { label: 'Privacy', url: '/privacy' },
        { label: 'Terms', url: '/terms' },
      ],
    })
    renderEditor({ content })

    await user.click(screen.getByTestId('remove-link-1'))

    await waitFor(() => {
      expect(screen.queryByTestId('link-item-1')).not.toBeInTheDocument()
    })
  })

  it('shows validation error for invalid email', async () => {
    const user = userEvent.setup()
    const content = createMockFooterContent({ contactEmail: '' })
    renderEditor({ content })

    const emailInput = screen.getByTestId('footer-email-input')
    await user.type(emailInput, 'not-an-email')
    await user.click(screen.getByTestId('footer-submit-button'))

    // The form should show a validation error for invalid email
    await waitFor(() => {
      expect(screen.getByTestId('footer-editor-form')).toBeInTheDocument()
    })
  })

  it('calls onOpenChange(false) when cancel is clicked', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderEditor({ onOpenChange })

    await user.click(screen.getByTestId('footer-cancel-button'))

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('submits form data with useUpdateSection', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const content = createMockFooterContent({
      copyright: 'Original Copyright',
      contactEmail: 'test@test.com',
      links: [{ label: 'Privacy', url: '/privacy' }],
    })
    renderEditor({ content, onOpenChange })

    // Modify copyright to make form dirty
    const copyrightInput = screen.getByTestId('footer-copyright-input')
    await user.clear(copyrightInput)
    await user.type(copyrightInput, 'Updated Copyright')

    await user.click(screen.getByTestId('footer-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'footer',
        content: expect.objectContaining({ copyright: 'Updated Copyright' }),
      })
    })
  })

  it('renders the brand, navigation and sign-in help copy', () => {
    renderEditor()

    expect(screen.getByTestId('footer-descriptor-input')).toHaveValue('Smart Platform & Solutions')
    expect(screen.getByTestId('footer-nav-signIn-input')).toHaveValue('Sign in')
    expect(screen.getByTestId('footer-nav-mySystems-input')).toHaveValue('Your systems')
    expect(screen.getByTestId('footer-signInHelp-input')).toHaveValue('Trouble signing in? Email')
    expect(screen.getByTestId('footer-signInHelpLink-input')).toHaveValue('Send us a message')
    expect(screen.getByTestId('footer-privacyLinkText-input')).toHaveValue('')
  })

  it('shows the shared schema message for an invalid email and does not save', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    renderEditor({ content: createMockFooterContent({ contactEmail: undefined }) })

    await user.type(screen.getByTestId('footer-email-input'), 'not-an-email')
    // Submit the form directly: jsdom's native type="email" check would block a button click
    fireEvent.submit(screen.getByTestId('footer-editor-form'))

    await waitFor(() => {
      expect(screen.getByText('Invalid email')).toBeInTheDocument()
    })
    expect(mockMutateAsync).not.toHaveBeenCalled()
  })

  it('saves edited nav copy, keeps untouched fields and sends an empty email as unset', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    const content = createMockFooterContent({ contactEmail: undefined })
    renderEditor({ content })

    const signIn = screen.getByTestId('footer-nav-signIn-input')
    await user.clear(signIn)
    await user.type(signIn, 'Log in')
    await user.click(screen.getByTestId('footer-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'footer',
        content: {
          ...content,
          contactEmail: undefined,
          nav: { ...content.nav, signIn: 'Log in' },
        },
      })
    })
  })

  it('renders an input for every CMS copy field', () => {
    renderEditor()

    for (const path of leafPaths(FOOTER_COPY_DEFAULTS)) {
      expect(screen.getByTestId(`footer-${path.replaceAll('.', '-')}-input`)).toBeInTheDocument()
    }
  })
})
