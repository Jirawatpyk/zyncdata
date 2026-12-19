import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))

const mockFrom = vi.fn()
const mockInsert = vi.fn()
const mockSelect = vi.fn()
const mockSingle = vi.fn()

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({ from: mockFrom }),
}))

import { createContactMessage, type CreateContactMessageInput } from './mutations'

const input: CreateContactMessageInput = {
  name: 'Somchai',
  email: 'somchai@example.com',
  message: 'We need access for our finance team.',
  source: 'closing',
  ipAddress: '1.2.3.4',
  userAgent: 'TestAgent',
}

beforeEach(() => {
  vi.clearAllMocks()
  mockFrom.mockReturnValue({ insert: mockInsert })
  mockInsert.mockReturnValue({ select: mockSelect })
  mockSelect.mockReturnValue({ single: mockSingle })
  mockSingle.mockResolvedValue({ data: { id: 'msg-1' }, error: null })
})

describe('createContactMessage', () => {
  it('inserts a snake_case row into contact_messages', async () => {
    await createContactMessage(input)

    expect(mockFrom).toHaveBeenCalledWith('contact_messages')
    expect(mockInsert).toHaveBeenCalledWith({
      name: 'Somchai',
      email: 'somchai@example.com',
      message: 'We need access for our finance team.',
      source: 'closing',
      ip_address: '1.2.3.4',
      user_agent: 'TestAgent',
    })
  })

  it('does not set status, so the database default (new) applies', async () => {
    await createContactMessage(input)

    expect(mockInsert.mock.calls[0][0]).not.toHaveProperty('status')
  })

  it('stores null IP and user agent when they are unknown', async () => {
    await createContactMessage({ ...input, ipAddress: null, userAgent: null })

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ ip_address: null, user_agent: null }),
    )
  })

  it('returns the new row id', async () => {
    const result = await createContactMessage(input)

    expect(mockSelect).toHaveBeenCalledWith('id')
    expect(result).toEqual({ id: 'msg-1' })
  })

  it('throws when the insert fails', async () => {
    const dbError = { message: 'new row violates check constraint', code: '23514' }
    mockSingle.mockResolvedValue({ data: null, error: dbError })

    await expect(createContactMessage(input)).rejects.toBe(dbError)
  })
})
