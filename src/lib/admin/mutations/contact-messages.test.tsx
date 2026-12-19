import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { useUpdateContactMessageStatus } from './contact-messages'
import { QueryClient } from '@tanstack/react-query'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockContactMessage } from '@/lib/test-utils/mock-factories'
import type { ContactMessage } from '@/lib/validations/contact'

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

const ID_A = '00000000-0000-4000-a000-000000000001'
const ID_B = '00000000-0000-4000-a000-000000000002'
const ALL_KEY = ['admin', 'contact-messages', 'all']
const NEW_KEY = ['admin', 'contact-messages', 'new']

function seededClient() {
  // Default gcTime: the seeded lists have no observers, so gcTime 0 would drop them
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  queryClient.setQueryData<ContactMessage[]>(ALL_KEY, [
    createMockContactMessage({ id: ID_A, status: 'new' }),
    createMockContactMessage({ id: ID_B, status: 'read' }),
  ])
  queryClient.setQueryData<ContactMessage[]>(NEW_KEY, [
    createMockContactMessage({ id: ID_A, status: 'new' }),
  ])
  return queryClient
}

describe('useUpdateContactMessageStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends PATCH /api/admin/contact-messages/[id] with the new status', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({ data: createMockContactMessage({ id: ID_A, status: 'read' }), error: null }),
    })

    const { result } = renderHook(() => useUpdateContactMessageStatus(), {
      wrapper: createQueryWrapper(),
    })

    result.current.mutate({ id: ID_A, status: 'read' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockFetch).toHaveBeenCalledWith(`/api/admin/contact-messages/${ID_A}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'read' }),
    })
    expect(result.current.data?.status).toBe('read')
  })

  it('updates every cached inbox list optimistically', async () => {
    mockFetch.mockImplementation(() => new Promise(() => {}))
    const queryClient = seededClient()

    const { result } = renderHook(() => useUpdateContactMessageStatus(), {
      wrapper: createQueryWrapper(queryClient),
    })

    result.current.mutate({ id: ID_A, status: 'archived' })

    await waitFor(() => {
      expect(queryClient.getQueryData<ContactMessage[]>(ALL_KEY)?.[0].status).toBe('archived')
    })
    expect(queryClient.getQueryData<ContactMessage[]>(ALL_KEY)?.[1].status).toBe('read')
    expect(queryClient.getQueryData<ContactMessage[]>(NEW_KEY)?.[0].status).toBe('archived')
  })

  it('rolls back every list and shows a toast when the request fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () =>
        Promise.resolve({ data: null, error: { message: 'Failed', code: 'INTERNAL_ERROR' } }),
    })
    const queryClient = seededClient()

    const { result } = renderHook(() => useUpdateContactMessageStatus(), {
      wrapper: createQueryWrapper(queryClient),
    })

    result.current.mutate({ id: ID_A, status: 'archived' })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(queryClient.getQueryData<ContactMessage[]>(ALL_KEY)?.[0].status).toBe('new')
    expect(queryClient.getQueryData<ContactMessage[]>(NEW_KEY)?.[0].status).toBe('new')
    expect(toast.error).toHaveBeenCalledWith('Failed to update message status')
  })

  it('invalidates the inbox queries once settled', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({ data: createMockContactMessage({ id: ID_A, status: 'read' }), error: null }),
    })
    const queryClient = seededClient()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    const { result } = renderHook(() => useUpdateContactMessageStatus(), {
      wrapper: createQueryWrapper(queryClient),
    })

    result.current.mutate({ id: ID_A, status: 'read' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin', 'contact-messages'] })
  })
})
