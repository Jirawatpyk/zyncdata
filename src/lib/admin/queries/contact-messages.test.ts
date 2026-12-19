import { describe, it, expect, vi, beforeEach } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { contactMessagesQueryOptions, CONTACT_MESSAGES_QUERY_KEY } from './contact-messages'
import { ApiError } from './api-adapter'
import { createMockContactMessageList } from '@/lib/test-utils/mock-factories'

const mockFetch = vi.fn()
global.fetch = mockFetch

function fetchWith(options: ReturnType<typeof contactMessagesQueryOptions>) {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(options)
}

describe('contactMessagesQueryOptions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('keys every inbox query under the shared prefix', () => {
    expect(contactMessagesQueryOptions().queryKey).toEqual([...CONTACT_MESSAGES_QUERY_KEY, 'all'])
    expect(contactMessagesQueryOptions('new').queryKey).toEqual([...CONTACT_MESSAGES_QUERY_KEY, 'new'])
  })

  it('fetches every message when no status is given', async () => {
    const messages = createMockContactMessageList(2)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: messages, error: null }),
    })

    const result = await fetchWith(contactMessagesQueryOptions())

    expect(mockFetch).toHaveBeenCalledWith('/api/admin/contact-messages')
    expect(result).toEqual(messages)
  })

  it('passes the status filter as a query parameter', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: [], error: null }),
    })

    await fetchWith(contactMessagesQueryOptions('archived'))

    expect(mockFetch).toHaveBeenCalledWith('/api/admin/contact-messages?status=archived')
  })

  it('throws an ApiError when the API returns an error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: () => Promise.resolve({ data: null, error: { message: 'Forbidden', code: 'FORBIDDEN' } }),
    })

    await expect(fetchWith(contactMessagesQueryOptions())).rejects.toBeInstanceOf(ApiError)
  })
})
