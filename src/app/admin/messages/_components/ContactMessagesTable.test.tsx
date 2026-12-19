import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react'
import { axe } from 'jest-axe'
import ContactMessagesTable, { MESSAGE_PREVIEW_LENGTH } from './ContactMessagesTable'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockContactMessage } from '@/lib/test-utils/mock-factories'

// A small cap keeps the "latest N" tests fast; the real cap is 500
vi.mock('@/lib/validations/contact', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/validations/contact')>()),
  CONTACT_MESSAGES_LIST_LIMIT: 2,
}))

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

const ID_A = '00000000-0000-4000-a000-000000000001'
const ID_B = '00000000-0000-4000-a000-000000000002'

function respondWith(data: unknown) {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve({ data, error: null }),
  })
}

async function renderLoaded(messages: ReturnType<typeof createMockContactMessage>[]) {
  respondWith(messages)
  const utils = render(<ContactMessagesTable />, { wrapper: createQueryWrapper() })
  await waitFor(() => {
    expect(screen.getByTestId('messages-table')).toBeInTheDocument()
  })
  return utils
}

describe('ContactMessagesTable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows a loading state while messages load', () => {
    mockFetch.mockImplementation(() => new Promise(() => {}))
    render(<ContactMessagesTable />, { wrapper: createQueryWrapper() })

    expect(screen.getByTestId('messages-table-loading')).toBeInTheDocument()
    expect(screen.getByText('Loading messages')).toBeInTheDocument()
  })

  it('fetches every message from the admin API', async () => {
    await renderLoaded([createMockContactMessage({ id: ID_A })])

    expect(mockFetch).toHaveBeenCalledWith('/api/admin/contact-messages')
  })

  it('shows an error state when loading fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () =>
        Promise.resolve({ data: null, error: { message: 'Server error', code: 'INTERNAL_ERROR' } }),
    })

    render(<ContactMessagesTable />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('messages-table-error')).toBeInTheDocument()
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load messages')
  })

  it('shows the empty state when there are no messages', async () => {
    respondWith([])

    render(<ContactMessagesTable />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('empty-state')).toBeInTheDocument()
    })
    expect(screen.getByText('No messages yet')).toBeInTheDocument()
    expect(screen.queryByTestId('messages-table')).not.toBeInTheDocument()
  })

  it('renders one row per message with name, email, source and status', async () => {
    await renderLoaded([
      createMockContactMessage({
        id: ID_A,
        name: 'Somchai',
        email: 'somchai@example.com',
        source: 'hero',
        status: 'new',
      }),
      createMockContactMessage({
        id: ID_B,
        name: 'Malee',
        email: 'malee@example.com',
        source: 'closing',
        status: 'archived',
      }),
    ])

    const rowA = screen.getByTestId(`message-row-${ID_A}`)
    expect(within(rowA).getByText('Somchai')).toBeInTheDocument()
    expect(within(rowA).getByText('Hero form')).toBeInTheDocument()
    expect(within(rowA).getByTestId(`status-select-${ID_A}`)).toHaveTextContent('New')

    const rowB = screen.getByTestId(`message-row-${ID_B}`)
    expect(within(rowB).getByText('Closing form')).toBeInTheDocument()
    expect(within(rowB).getByTestId(`status-select-${ID_B}`)).toHaveTextContent('Archived')

    expect(screen.getByTestId('messages-count')).toHaveTextContent('2 messages, 1 new')
  })

  it('says only the latest messages are listed when the list reaches the cap', async () => {
    await renderLoaded([
      createMockContactMessage({ id: ID_B }),
      createMockContactMessage({ id: ID_A }),
    ])

    expect(screen.getByTestId('messages-limit-note')).toHaveTextContent(
      'Showing the latest 2 messages. Older ones are not listed.',
    )
  })

  it('does not show the cap note below the cap', async () => {
    await renderLoaded([createMockContactMessage({ id: ID_A })])

    expect(screen.queryByTestId('messages-limit-note')).not.toBeInTheDocument()
  })

  it('keeps the API order (newest first)', async () => {
    await renderLoaded([
      createMockContactMessage({ id: ID_B, name: 'Newer' }),
      createMockContactMessage({ id: ID_A, name: 'Older' }),
    ])

    const rows = screen.getAllByTestId(/^message-row-/)
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual([
      `message-row-${ID_B}`,
      `message-row-${ID_A}`,
    ])
  })

  it('links the email address with mailto', async () => {
    await renderLoaded([createMockContactMessage({ id: ID_A, email: 'somchai@example.com' })])

    expect(screen.getByRole('link', { name: 'somchai@example.com' })).toHaveAttribute(
      'href',
      'mailto:somchai@example.com',
    )
  })

  it('shows the received time in a time element with the ISO timestamp', async () => {
    const createdAt = new Date(Date.now() - 5 * 60_000).toISOString()
    await renderLoaded([createMockContactMessage({ id: ID_A, createdAt })])

    const time = screen.getByText(/5 minutes ago/)
    expect(time.tagName).toBe('TIME')
    expect(time).toHaveAttribute('dateTime', createdAt)
  })

  it('shows short messages in full without a toggle', async () => {
    await renderLoaded([createMockContactMessage({ id: ID_A, message: 'Short message here.' })])

    expect(screen.getByTestId(`message-text-${ID_A}`)).toHaveTextContent('Short message here.')
    expect(screen.queryByTestId(`message-toggle-${ID_A}`)).not.toBeInTheDocument()
  })

  it('cuts long messages and expands and collapses them', async () => {
    const longMessage = `${'a'.repeat(MESSAGE_PREVIEW_LENGTH)}TAIL`
    await renderLoaded([createMockContactMessage({ id: ID_A, message: longMessage })])

    const text = screen.getByTestId(`message-text-${ID_A}`)
    const toggle = screen.getByTestId(`message-toggle-${ID_A}`)
    expect(text).not.toHaveTextContent('TAIL')
    expect(text.textContent?.endsWith('…')).toBe(true)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAttribute('aria-controls', text.id)
    expect(toggle).toHaveTextContent('Show more')

    fireEvent.click(toggle)

    expect(text).toHaveTextContent(longMessage)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveTextContent('Show less')

    fireEvent.click(toggle)

    expect(text).not.toHaveTextContent('TAIL')
  })

  it('renders message text as plain text, not HTML', async () => {
    await renderLoaded([
      createMockContactMessage({ id: ID_A, message: '<img src=x onerror=alert(1)> hello' }),
    ])

    const text = screen.getByTestId(`message-text-${ID_A}`)
    expect(text.querySelector('img')).toBeNull()
    expect(text).toHaveTextContent('<img src=x onerror=alert(1)> hello')
  })

  it('labels each status select with the sender name', async () => {
    await renderLoaded([createMockContactMessage({ id: ID_A, name: 'Somchai' })])

    expect(screen.getByRole('combobox', { name: 'Status for message from Somchai' })).toBeInTheDocument()
  })

  it('sends a PATCH when the status changes', async () => {
    await renderLoaded([createMockContactMessage({ id: ID_A, status: 'new' })])
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({ data: createMockContactMessage({ id: ID_A, status: 'read' }), error: null }),
    })
    respondWith([createMockContactMessage({ id: ID_A, status: 'read' })])

    fireEvent.pointerDown(screen.getByTestId(`status-select-${ID_A}`), {
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
    })
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Read' })).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole('option', { name: 'Read' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(`/api/admin/contact-messages/${ID_A}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'read' }),
      })
    })
    await waitFor(() => {
      expect(screen.getByTestId(`status-select-${ID_A}`)).toHaveTextContent('Read')
    })
  })

  it('offers all three statuses', async () => {
    await renderLoaded([createMockContactMessage({ id: ID_A })])

    fireEvent.pointerDown(screen.getByTestId(`status-select-${ID_A}`), {
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
    })

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'New' })).toBeInTheDocument()
    })
    expect(screen.getByRole('option', { name: 'Read' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Archived' })).toBeInTheDocument()
  })

  it('has no accessibility violations', async () => {
    const { container } = await renderLoaded([
      createMockContactMessage({ id: ID_A, message: 'x'.repeat(MESSAGE_PREVIEW_LENGTH + 10) }),
    ])

    await act(async () => {
      const results = await axe(container)
      expect(results).toHaveNoViolations()
    })
  })
})
