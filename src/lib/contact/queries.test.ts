import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockContactMessageDb } from '@/lib/test-utils/mock-factories'
import { CONTACT_MESSAGES_LIST_LIMIT } from '@/lib/validations/contact'

vi.mock('server-only', () => ({}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

import { createClient } from '@/lib/supabase/server'
import { listContactMessages, CONTACT_MESSAGE_SELECT_COLUMNS } from './queries'

const mockFrom = vi.fn()
const mockSelect = vi.fn()
const mockEq = vi.fn()
const mockOrder = vi.fn()
const mockLimit = vi.fn()

function setupQuery(result: { data: unknown; error: unknown }) {
  // The builder is chainable: select() → [eq()] → order() → limit()
  const builder = { eq: mockEq, order: mockOrder, limit: mockLimit }
  mockSelect.mockReturnValue(builder)
  mockEq.mockReturnValue(builder)
  mockOrder.mockReturnValue(builder)
  mockLimit.mockResolvedValue(result)
  mockFrom.mockReturnValue({ select: mockSelect })
  vi.mocked(createClient).mockResolvedValue({
    from: mockFrom,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock requires partial type
  } as any)
}

describe('listContactMessages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('selects the inbox columns without ip_address or user_agent', async () => {
    setupQuery({ data: [], error: null })

    await listContactMessages()

    expect(mockFrom).toHaveBeenCalledWith('contact_messages')
    expect(mockSelect).toHaveBeenCalledWith(CONTACT_MESSAGE_SELECT_COLUMNS)
    expect(CONTACT_MESSAGE_SELECT_COLUMNS).not.toContain('ip_address')
    expect(CONTACT_MESSAGE_SELECT_COLUMNS).not.toContain('user_agent')
  })

  it('orders newest first', async () => {
    setupQuery({ data: [], error: null })

    await listContactMessages()

    expect(mockOrder).toHaveBeenCalledWith('created_at', { ascending: false })
  })

  it('caps the list at the newest CONTACT_MESSAGES_LIST_LIMIT rows', async () => {
    setupQuery({ data: [], error: null })

    await listContactMessages()

    expect(CONTACT_MESSAGES_LIST_LIMIT).toBe(500)
    expect(mockLimit).toHaveBeenCalledWith(CONTACT_MESSAGES_LIST_LIMIT)
    const orderCall = mockOrder.mock.invocationCallOrder[0]
    const limitCall = mockLimit.mock.invocationCallOrder[0]
    expect(orderCall).toBeLessThan(limitCall)
  })

  it('does not filter by status when none is given', async () => {
    setupQuery({ data: [], error: null })

    await listContactMessages()

    expect(mockEq).not.toHaveBeenCalled()
  })

  it('filters by status when one is given', async () => {
    setupQuery({ data: [], error: null })

    await listContactMessages('new')

    expect(mockEq).toHaveBeenCalledWith('status', 'new')
  })

  it('returns messages in camelCase', async () => {
    setupQuery({
      data: [
        createMockContactMessageDb(),
        createMockContactMessageDb({
          id: 'a23bc45d-67ef-4901-b234-5c6d7e8f9012',
          source: 'closing',
          status: 'archived',
        }),
      ],
      error: null,
    })

    const result = await listContactMessages()

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({
      id: 'c0a8012e-7f3b-4c5d-9e6f-1a2b3c4d5e6f',
      name: 'Somchai Jaidee',
      email: 'somchai@example.com',
      message: 'Hello, I would like to learn more about your platform.',
      source: 'hero',
      status: 'new',
      createdAt: '2026-12-19T08:00:00+00:00',
      updatedAt: '2026-12-19T08:00:00+00:00',
    })
    expect(result[1]).toMatchObject({ source: 'closing', status: 'archived' })
  })

  it('throws when Supabase returns an error', async () => {
    const dbError = { message: 'permission denied', code: '42501' }
    setupQuery({ data: null, error: dbError })

    await expect(listContactMessages()).rejects.toBe(dbError)
  })

  it('throws when a row has an unexpected status', async () => {
    setupQuery({ data: [createMockContactMessageDb({ status: 'spam' })], error: null })

    await expect(listContactMessages()).rejects.toThrow()
  })
})
