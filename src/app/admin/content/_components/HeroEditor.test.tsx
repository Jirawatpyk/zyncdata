import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import HeroEditor from './HeroEditor'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockHeroContent } from '@/lib/test-utils/mock-factories'

import { HERO_COPY_DEFAULTS } from '@/lib/validations/content'

vi.mock('@/lib/admin/mutations/content', () => ({
  useUpdateSection: vi.fn(() => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  })),
}))

const Wrapper = createQueryWrapper()

/** Copy fields kept in the schema for stored rows but no longer shown on the page */
const RETIRED = ['legend.total', ...Object.keys(HERO_COPY_DEFAULTS.mine).map((k) => `mine.${k}`)]

/** Dotted paths of every string leaf in a copy-defaults object */
function leafPaths(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, inner]) =>
    typeof inner === 'object' && inner !== null ? leafPaths(inner, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

function renderEditor(overrides?: Partial<Parameters<typeof HeroEditor>[0]>) {
  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    content: createMockHeroContent(),
  }
  return render(<HeroEditor {...defaultProps} {...overrides} />, { wrapper: Wrapper })
}

describe('HeroEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders form with pre-populated data', () => {
    const content = createMockHeroContent({ title: 'My Title', subtitle: 'My Sub' })
    renderEditor({ content })

    expect(screen.getByTestId('hero-title-input')).toHaveValue('My Title')
    expect(screen.getByTestId('hero-subtitle-input')).toHaveValue('My Sub')
  })

  it('shows validation errors for empty required fields', async () => {
    const user = userEvent.setup()
    const content = createMockHeroContent({ title: 'Has Title', subtitle: 'Has Sub', description: 'Has Desc' })
    renderEditor({ content })

    // Clear title to make it empty and dirty
    const titleInput = screen.getByTestId('hero-title-input')
    await user.clear(titleInput)
    await user.click(screen.getByTestId('hero-submit-button'))

    // Now with .min(1) validation, empty title triggers error
    await waitFor(() => {
      expect(screen.getByText('Title is required')).toBeInTheDocument()
    })
  })

  it('shows an error and does not save when the headline is empty', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    renderEditor()

    await user.clear(screen.getByTestId('hero-statement-input'))
    await user.click(screen.getByTestId('hero-submit-button'))

    await waitFor(() => {
      expect(screen.getByText('Headline is required')).toBeInTheDocument()
    })
    expect(mockMutateAsync).not.toHaveBeenCalled()
  })

  it('edits the description as plain text (no rich-text editor)', () => {
    renderEditor({ content: createMockHeroContent({ description: 'From DxT.' }) })

    const description = screen.getByTestId('hero-description-input')
    expect(description.tagName).toBe('TEXTAREA')
    expect(description).toHaveValue('From DxT.')
  })

  it('opens a description saved as rich text (older rows) as its text', () => {
    renderEditor({ content: createMockHeroContent({ description: '<p>From <strong>DxT</strong>.</p><p>Hi</p>' }) })

    expect(screen.getByTestId('hero-description-input')).toHaveValue('From DxT. Hi')
  })

  it('says saves are drafts and that the title is the site name, not page copy', () => {
    renderEditor()

    expect(screen.getByText(/saved as a draft until you publish/)).toBeInTheDocument()
    expect(screen.queryByText(/go live immediately/)).not.toBeInTheDocument()
    expect(screen.getByText('Site name (browser tab and link previews) *')).toBeInTheDocument()
  })

  it('calls onOpenChange(false) when cancel is clicked', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderEditor({ onOpenChange })

    await user.click(screen.getByTestId('hero-cancel-button'))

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
    const content = createMockHeroContent({ title: 'Original', subtitle: 'Sub', description: '<p>Desc</p>' })
    renderEditor({ content, onOpenChange })

    // Modify title to make form dirty (isDirty check on submit button)
    const titleInput = screen.getByTestId('hero-title-input')
    await user.clear(titleInput)
    await user.type(titleInput, 'Updated Title')

    await user.click(screen.getByTestId('hero-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'hero',
        content: expect.objectContaining({ title: 'Updated Title' }),
      })
    })
  })

  it('renders the headline and the new hero copy groups', () => {
    renderEditor({ content: createMockHeroContent({ statement: 'One portal.' }) })

    expect(screen.getByTestId('hero-statement-input')).toHaveValue('One portal.')
    expect(screen.getByTestId('hero-legend-stale-input')).toHaveValue('Last known status, checked {t} ago')
    expect(screen.getByTestId('hero-hub-more-input')).toHaveValue('+{n}')
    expect(screen.getByTestId('hero-hub-moreAria-input')).toHaveValue('{n} more systems. Show the Systems list.')
    expect(screen.getByTestId('hero-legend-liveNone-input')).toHaveValue('Systems are being added to the portal.')
    expect(screen.getByTestId('hero-arc-focusText-input')).toHaveValue('{desc}. Press Enter to show it in the Systems list.')
    expect(screen.getByTestId('hero-actions-signIn-input')).toHaveValue('Sign in')
    expect(screen.getByTestId('hero-actions-talk-input')).toHaveValue('Talk to DxT')
    expect(screen.getByTestId('hero-actions-mySystems-input')).toHaveValue('Your systems')
  })

  it('groups the action labels under "Hero buttons", each with where it goes', () => {
    renderEditor()

    expect(screen.getByText('Hero buttons')).toBeInTheDocument()
    expect(screen.getByText('Shown to signed-in visitors; goes to the Systems list.')).toBeInTheDocument()
    expect(screen.getByText('Goes to the contact form.')).toBeInTheDocument()
  })

  it('has no signed-in panel inputs (retired from the page); their stored values are kept on save', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    const content = createMockHeroContent()
    content.mine.heading = 'My systems'
    renderEditor({ content })

    expect(screen.queryByText('Signed-in panel')).not.toBeInTheDocument()
    for (const key of Object.keys(HERO_COPY_DEFAULTS.mine)) {
      expect(screen.queryByTestId(`hero-mine-${key}-input`)).not.toBeInTheDocument()
    }

    const talk = screen.getByTestId('hero-actions-talk-input')
    await user.clear(talk)
    await user.type(talk, 'Contact us')
    await user.click(screen.getByTestId('hero-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'hero',
        content: expect.objectContaining({
          mine: { ...HERO_COPY_DEFAULTS.mine, heading: 'My systems' },
          actions: { ...HERO_COPY_DEFAULTS.actions, talk: 'Contact us' },
        }),
      })
    })
  })

  it('a blank action label is an error and does not save', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    renderEditor()

    await user.clear(screen.getByTestId('hero-actions-signIn-input'))
    await user.click(screen.getByTestId('hero-submit-button'))

    await waitFor(() => {
      expect(screen.getByText('This text is required')).toBeInTheDocument()
    })
    expect(mockMutateAsync).not.toHaveBeenCalled()
  })

  it('saves an edited headline and keeps every untouched field', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    const content = createMockHeroContent({ description: '<p>Desc</p>' })
    renderEditor({ content })

    const statement = screen.getByTestId('hero-statement-input')
    await user.clear(statement)
    await user.type(statement, 'New headline')
    await user.click(screen.getByTestId('hero-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'hero',
        content: { ...content, description: 'Desc', statement: 'New headline' },
      })
    })
  })

  it('renders an input for every CMS copy field the page shows', () => {
    renderEditor()

    for (const path of leafPaths(HERO_COPY_DEFAULTS).filter((p) => !RETIRED.includes(p))) {
      expect(screen.getByTestId(`hero-${path.replaceAll('.', '-')}-input`)).toBeInTheDocument()
    }
  })

  it('has no input for the retired system total (the stored value is kept on save)', async () => {
    const { useUpdateSection } = await import('@/lib/admin/mutations/content')
    const mockMutateAsync = vi.fn().mockResolvedValue({})
    vi.mocked(useUpdateSection).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useUpdateSection>)

    const user = userEvent.setup()
    const content = createMockHeroContent()
    content.legend.total = '{total} items:'
    renderEditor({ content })

    expect(screen.queryByTestId('hero-legend-total-input')).not.toBeInTheDocument()
    expect(screen.queryByText('System total')).not.toBeInTheDocument()

    const more = screen.getByTestId('hero-hub-more-input')
    await user.clear(more)
    await user.type(more, 'and {{n} more')
    await user.click(screen.getByTestId('hero-submit-button'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        section: 'hero',
        content: expect.objectContaining({
          legend: expect.objectContaining({ total: '{total} items:' }),
          hub: { ...HERO_COPY_DEFAULTS.hub, more: 'and {n} more' },
        }),
      })
    })
  })

  it('names the screen-reader group after the hub', () => {
    renderEditor()

    expect(screen.getByText('System hub (screen readers)')).toBeInTheDocument()
    expect(screen.queryByText('System arc (screen readers)')).not.toBeInTheDocument()
  })
})
