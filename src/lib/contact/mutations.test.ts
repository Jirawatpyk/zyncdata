import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))

const mockFrom = vi.fn()
const mockInsert = vi.fn()
const mockSelect = vi.fn()
const mockSingle = vi.fn()

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => ({ from: mockFrom }),
}))

const mockServerFrom = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => Promise.resolve({ from: mockServerFrom }),
}))

import {
  createContactMessage,
  updateContactMessageStatus,
  type CreateContactMessageInput,
} from './mutations'
import { createMockContactMessageDb } from '@/lib/test-utils/mock-factories'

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

describe('updateContactMessageStatus', () => {
  const id = 'c0a8012e-7f3b-4c5d-9e6f-1a2b3c4d5e6f'
  const mockUpdate = vi.fn()
  const mockEq = vi.fn()
  const mockUpdateSelect = vi.fn()
  const mockMaybeSingle = vi.fn()

  beforeEach(() => {
    mockServerFrom.mockReturnValue({ update: mockUpdate })
    mockUpdate.mockReturnValue({ eq: mockEq })
    mockEq.mockReturnValue({ select: mockUpdateSelect })
    mockUpdateSelect.mockReturnValue({ maybeSingle: mockMaybeSingle })
    mockMaybeSingle.mockResolvedValue({
      data: createMockContactMessageDb({ id, status: 'read' }),
      error: null,
    })
  })

  it('updates the status through the RLS-bound server client', async () => {
    await updateContactMessageStatus(id, 'read')

    expect(mockServerFrom).toHaveBeenCalledWith('contact_messages')
    expect(mockUpdate).toHaveBeenCalledWith({ status: 'read' })
    expect(mockEq).toHaveBeenCalledWith('id', id)
    expect(mockUpdateSelect).toHaveBeenCalledWith(
      'id, name, email, message, source, status, created_at, updated_at',
    )
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('returns the updated message in camelCase', async () => {
    const result = await updateContactMessageStatus(id, 'read')

    expect(result).toEqual({
      id,
      name: 'Somchai Jaidee',
      email: 'somchai@example.com',
      message: 'Hello, I would like to learn more about your platform.',
      source: 'hero',
      status: 'read',
      createdAt: '2026-12-19T08:00:00+00:00',
      updatedAt: '2026-12-19T08:00:00+00:00',
    })
  })

  it('returns null when no row was updated', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: null })

    await expect(updateContactMessageStatus(id, 'archived')).resolves.toBeNull()
  })

  it('throws when the update fails', async () => {
    const dbError = { message: 'permission denied', code: '42501' }
    mockMaybeSingle.mockResolvedValue({ data: null, error: dbError })

    await expect(updateContactMessageStatus(id, 'archived')).rejects.toBe(dbError)
  })
})
