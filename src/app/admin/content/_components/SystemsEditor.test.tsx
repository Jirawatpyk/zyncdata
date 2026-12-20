import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SystemsEditor from './SystemsEditor'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockSystemsContent } from '@/lib/test-utils/mock-factories'
import { useUpdateSection } from '@/lib/admin/mutations/content'
import { SYSTEMS_COPY_DEFAULTS } from '@/lib/validations/content'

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

function renderEditor(overrides?: Partial<Parameters<typeof SystemsEditor>[0]>) {
  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    content: createMockSystemsContent(),
  }
  return render(<SystemsEditor {...defaultProps} {...overrides} />, { wrapper: Wrapper })
}

function mockMutation() {
  const mutateAsync = vi.fn().mockResolvedValue({})
  vi.mocked(useUpdateSection).mockReturnValue({
    mutateAsync,
    isPending: false,
  } as unknown as ReturnType<typeof useUpdateSection>)
  return mutateAsync
}

describe('SystemsEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders section and nested status fields with their current copy', () => {
    renderEditor({ content: createMockSystemsContent({ heading: 'Systems', subtitle: 'All of them' }) })

    expect(screen.getByTestId('systems-heading-input')).toHaveValue('Systems')
    expect(screen.getByTestId('systems-subtitle-input')).toHaveValue('All of them')
    expect(screen.getByTestId('systems-signedOutNote-input')).toHaveValue('Sign in to open the systems that are online.')
    expect(screen.getByTestId('systems-status-soon-input')).toHaveValue('Coming soon')
    expect(screen.getByTestId('systems-status-count-online-input')).toHaveValue('{n} online')
    expect(screen.getByTestId('systems-openAria-input')).toHaveValue('{name}, {status}. Open: {desc} (opens in a new tab)')
  })

  it('edits the featured card action (signed in), with a hint', () => {
    renderEditor({ content: createMockSystemsContent({ openCta: 'Launch' }) })

    const input = screen.getByTestId('systems-openCta-input')
    expect(input).toHaveValue('Launch')
    expect(input).toHaveAccessibleName('Featured card action (signed in)')
    expect(input).toHaveAccessibleDescription(/opens the system in a new tab/)
  })

  it('lists the placeholders a template must keep', () => {
    renderEditor()

    // openAria and signInAria use the same three placeholders
    expect(screen.getAllByText('Keep {name}, {status}, {desc}: filled in on the page.')).toHaveLength(2)
    expect(screen.getByTestId('systems-status-count-soon-input')).toHaveAccessibleDescription(
      'Keep {n}: filled in on the page.',
    )
  })

  it('keeps status groups collapsed until opened', () => {
    renderEditor()

    expect(screen.getByTestId('systems-group-status-words')).not.toHaveAttribute('open')
    expect(screen.getByTestId('systems-group-section').tagName).toBe('FIELDSET')
  })

  it('saves edited nested copy and keeps every untouched field', async () => {
    const mutateAsync = mockMutation()
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const content = createMockSystemsContent()
    renderEditor({ content, onOpenChange })

    const online = screen.getByTestId('systems-status-online-input')
    await user.clear(online)
    await user.type(online, 'Up')
    await user.click(screen.getByTestId('systems-submit-button'))

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith({
        section: 'systems',
        content: {
          ...content,
          status: { ...content.status, online: 'Up' },
        },
      })
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('disables save until a field changes', () => {
    renderEditor()

    expect(screen.getByTestId('systems-submit-button')).toBeDisabled()
  })

  it('calls onOpenChange(false) when cancel is clicked', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderEditor({ onOpenChange })

    await user.click(screen.getByTestId('systems-cancel-button'))

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('renders an input for every CMS copy field', () => {
    renderEditor()

    for (const path of [...leafPaths(SYSTEMS_COPY_DEFAULTS), 'heading', 'subtitle']) {
      expect(screen.getByTestId(`systems-${path.replaceAll('.', '-')}-input`)).toBeInTheDocument()
    }
  })
})
