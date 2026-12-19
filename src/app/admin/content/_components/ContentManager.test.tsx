import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ContentManager from './ContentManager'
import { createQueryWrapper, createTestQueryClient } from '@/lib/test-utils'
import {
  createMockLandingPageContent,
  createMockContactContent,
  createMockSystemsContent,
  createMockHeroContent,
} from '@/lib/test-utils/mock-factories'
import type { LandingPageContent } from '@/lib/content/queries'

vi.mock('@/lib/admin/queries/content', () => ({
  contentQueryOptions: {
    queryKey: ['admin', 'content'] as const,
    queryFn: vi.fn(),
    staleTime: 60_000,
  },
}))

vi.mock('@/lib/admin/mutations/content', () => ({
  useUpdateSection: vi.fn(() => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  })),
}))

vi.mock('@/app/admin/_components/PublishButton', () => ({
  default: () => <button type="button">Publish</button>,
}))

vi.mock('@/components/patterns/DynamicTipTapEditor', () => ({
  DynamicTipTapEditor: () => <textarea data-testid="mock-editor" />,
}))

function renderManager(content: LandingPageContent = createMockLandingPageContent()) {
  const client = createTestQueryClient()
  client.setDefaultOptions({ queries: { staleTime: Infinity, retry: false } })
  client.setQueryData(['admin', 'content'], content)
  return render(<ContentManager />, { wrapper: createQueryWrapper(client) })
}

describe('ContentManager', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists every editable section in page order', () => {
    renderManager()

    const cards = screen.getAllByTestId(/^section-card-/)
    expect(cards.map((card) => card.dataset.testid)).toEqual([
      'section-card-hero',
      'section-card-pillars',
      'section-card-systems',
      'section-card-contact',
      'section-card-footer',
    ])
  })

  it('summarises the hero by its headline and the systems by heading and subtitle', () => {
    renderManager(createMockLandingPageContent({
      hero: createMockHeroContent({ statement: 'One portal.', subtitle: 'Access' }),
      systems: createMockSystemsContent({ heading: 'Systems', subtitle: 'Every system' }),
    }))

    expect(screen.getByTestId('section-card-hero')).toHaveTextContent('One portal. — Access')
    expect(screen.getByTestId('section-card-systems')).toHaveTextContent('Systems: Every system')
  })

  it('flags contact facts that are not set yet, and shows them once set', () => {
    const { unmount } = renderManager()
    expect(screen.getByTestId('section-card-contact')).toHaveTextContent(
      'Contact DxT | Reply time: not set | Privacy link: not set',
    )
    unmount()

    // A privacy URL without link text still renders no link
    const urlOnly = createMockContactContent({ replyTime: '2 working days', privacyUrl: 'https://dxt.example/privacy' })
    const second = renderManager(createMockLandingPageContent({ contact: urlOnly }))
    expect(screen.getByTestId('section-card-contact')).toHaveTextContent(
      'Contact DxT | Reply time: 2 working days | Privacy link: not set',
    )
    second.unmount()

    const complete = createMockContactContent({ replyTime: '2 working days', privacyUrl: 'https://dxt.example/privacy' })
    complete.form.privacyLinkText = 'Privacy policy'
    renderManager(createMockLandingPageContent({ contact: complete }))
    expect(screen.getByTestId('section-card-contact')).toHaveTextContent(
      'Contact DxT | Reply time: 2 working days | Privacy link: set',
    )
  })

  it.each([
    ['systems', 'systems-editor-dialog'],
    ['contact', 'contact-editor-dialog'],
    ['hero', 'hero-editor-dialog'],
    ['pillars', 'pillars-editor-dialog'],
    ['footer', 'footer-editor-dialog'],
  ])('opens the %s editor from its card', async (section, dialogTestId) => {
    const user = userEvent.setup()
    renderManager()

    expect(screen.queryByTestId(dialogTestId)).not.toBeInTheDocument()
    await user.click(screen.getByTestId(`edit-${section}-button`))

    await waitFor(() => {
      expect(screen.getByTestId(dialogTestId)).toBeInTheDocument()
    })
  })
})
