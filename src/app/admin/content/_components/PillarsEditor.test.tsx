import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PillarsEditor from './PillarsEditor'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockPillarItem, createMockPillarsContent } from '@/lib/test-utils/mock-factories'
import { DUPLICATE_PILLAR_CATEGORY_MESSAGE, PILLARS_COPY_DEFAULTS } from '@/lib/validations/content'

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

function renderEditor(overrides?: Partial<Parameters<typeof PillarsEditor>[0]>) {
  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    content: createMockPillarsContent(),
  }
  return render(<PillarsEditor {...defaultProps} {...overrides} />, { wrapper: Wrapper })
}

describe('PillarsEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders pillar items list', () => {
    const content = createMockPillarsContent({
      items: [
        createMockPillarItem({ title: 'P1', description: 'D1', url: null }),
        createMockPillarItem({ title: 'P2', description: 'D2', url: null }),
      ],
    })
    renderEditor({ content })

    expect(screen.getByTestId('pillar-item-0')).toBeInTheDocument()
    expect(screen.getByTestId('pillar-item-1')).toBeInTheDocument()
  })

  it('renders heading input with pre-populated data', () => {
    const content = createMockPillarsContent({ heading: 'Custom Heading' })
    renderEditor({ content })

    expect(screen.getByTestId('pillars-heading-input')).toHaveValue('Custom Heading')
  })

  it('adds a new pillar when Add Pillar is clicked', async () => {
    const user = userEvent.setup()
    renderEditor()

    // Initially 1 pillar (from mock factory)
    expect(screen.getByTestId('pillar-item-0')).toBeInTheDocument()

    await user.click(screen.getByTestId('add-pillar-button'))

    await waitFor(() => {
      expect(screen.getByTestId('pillar-item-1')).toBeInTheDocument()
    })
  })

  it('removes a pillar when remove is clicked (if more than 1)', async () => {
    const user = userEvent.setup()
    const content = createMockPillarsContent({
      items: [
        createMockPillarItem({ title: 'P1', description: 'D1', url: null }),
        createMockPillarItem({ title: 'P2', description: 'D2', url: null }),
      ],
    })
    renderEditor({ content })

    expect(screen.getByTestId('pillar-item-1')).toBeInTheDocument()

    await user.click(screen.getByTestId('remove-pillar-1'))

    await waitFor(() => {
      expect(screen.queryByTestId('pillar-item-1')).not.toBeInTheDocument()
    })
  })

  it('does not show remove button when only 1 pillar exists', () => {
    renderEditor()

    expect(screen.queryByTestId('remove-pillar-0')).not.toBeInTheDocument()
  })

  it('calls onOpenChange(false) when cancel is clicked', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderEditor({ onOpenChange })

    await user.click(screen.getByTestId('pillars-cancel-button'))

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
    const content = createMockPillarsContent({
      heading: 'Test Heading',
      items: [createMockPillarItem({ title: 'P1', description: 'D1', url: null })],
    })
    renderEditor({ content, onOpenChange })

    // Modify heading to make form dirty
    const headingInput = screen.getByTestId('pillars-heading-input')
    await user.clear(headingInput)
    await user.type(headingInput, 'Updated Heading')

    await user.click(screen.getByTestId('pillars-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'pillars',
        content: expect.objectContaining({ heading: 'Updated Heading' }),
      })
    })
  })

  it('renders each pillar category and link text, and the business line copy', () => {
    const content = createMockPillarsContent({
      items: [
        createMockPillarItem({ title: 'P1', category: 'dxt_smart_platform', linkLabel: 'Sign in at sls' }),
        createMockPillarItem({ title: 'P2', category: null }),
      ],
    })
    renderEditor({ content })

    expect(screen.getByTestId('pillar-category-0')).toHaveTextContent('DxT Smart Platform')
    expect(screen.getByTestId('pillar-category-1')).toHaveTextContent('None')
    expect(screen.getByTestId('pillar-link-label-0')).toHaveValue('Sign in at sls')
    expect(screen.getByTestId('pillars-pipelineLabel-input')).toHaveValue('In the pipeline')
    expect(screen.getByTestId('pillars-emptyText-input')).toHaveValue('No systems in the portal yet')
    expect(screen.getByTestId('pillars-emptyLink-input')).toHaveValue('Talk to DxT')
    expect(screen.getByTestId('pillars-otherHeading-input')).toHaveValue('Other')
    expect(screen.getByTestId('pillars-visit-input')).toHaveValue('Visit {domain}')
  })

  it('shows the duplicate-category message on the second pillar and does not save', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    const content = createMockPillarsContent({
      items: [
        createMockPillarItem({ title: 'P1', category: 'dxt_game' }),
        createMockPillarItem({ title: 'P2', category: 'dxt_game' }),
      ],
    })
    renderEditor({ content })

    await user.type(screen.getByTestId('pillars-heading-input'), '!')
    await user.click(screen.getByTestId('pillars-submit-button'))

    await waitFor(() => {
      expect(screen.getByText(DUPLICATE_PILLAR_CATEGORY_MESSAGE)).toBeInTheDocument()
    })
    expect(screen.getByTestId('pillar-item-1')).toHaveTextContent(DUPLICATE_PILLAR_CATEGORY_MESSAGE)
    expect(screen.getByTestId('pillar-item-0')).not.toHaveTextContent(DUPLICATE_PILLAR_CATEGORY_MESSAGE)
    expect(mockMutateAsync).not.toHaveBeenCalled()
  })

  it('saves edited link text and keeps categories and section copy', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    const content = createMockPillarsContent({
      otherHeading: 'Everything else',
      items: [createMockPillarItem({ title: 'P1', category: 'dxt_solutions', linkLabel: '' })],
    })
    renderEditor({ content })

    await user.type(screen.getByTestId('pillar-link-label-0'), 'Open site')
    await user.click(screen.getByTestId('pillars-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'pillars',
        content: {
          ...content,
          items: [{ ...content.items[0], linkLabel: 'Open site' }],
        },
      })
    })
  })

  it('adds a new pillar with no category', async () => {
    const user = userEvent.setup()
    renderEditor()

    await user.click(screen.getByTestId('add-pillar-button'))

    await waitFor(() => {
      expect(screen.getByTestId('pillar-category-1')).toHaveTextContent('None')
    })
  })

  it('renders an input for every CMS copy field', () => {
    renderEditor()

    for (const path of leafPaths(PILLARS_COPY_DEFAULTS)) {
      expect(screen.getByTestId(`pillars-${path.replaceAll('.', '-')}-input`)).toBeInTheDocument()
    }
  })
})
