import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))

vi.mock('next/headers', () => ({
  headers: vi.fn(),
}))

import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'
import { headers } from 'next/headers'
import { recordLoginEvent, getLoginHistory, getClientInfo } from './login-events'

const DB_ROW = {
  id: 'evt-001',
  user_id: 'user-001',
  email: 'test@dxt.com',
  event_type: 'login_success',
  ip_address: '127.0.0.1',
  user_agent: 'Mozilla/5.0',
  metadata: {},
  created_at: '2026-02-15T10:00:00Z',
}

describe('recordLoginEvent', () => {
  const mockInsert = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(createServiceClient).mockReturnValue({
      from: vi.fn().mockReturnValue({ insert: mockInsert }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock
    } as any)
  })

  it('should insert event with snake_case columns via service client', async () => {
    mockInsert.mockResolvedValue({ error: null })

    await recordLoginEvent({
      userId: 'user-001',
      email: 'test@dxt.com',
      eventType: 'login_success',
      ipAddress: '127.0.0.1',
      userAgent: 'Mozilla/5.0',
    })

    expect(mockInsert).toHaveBeenCalledWith({
      user_id: 'user-001',
      email: 'test@dxt.com',
      event_type: 'login_success',
      ip_address: '127.0.0.1',
      user_agent: 'Mozilla/5.0',
      metadata: {},
    })
  })

  it('should handle null userId for failed logins', async () => {
    mockInsert.mockResolvedValue({ error: null })

    await recordLoginEvent({
      userId: null,
      email: 'unknown@dxt.com',
      eventType: 'login_failure',
      ipAddress: null,
      userAgent: null,
    })

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: null,
        event_type: 'login_failure',
      }),
    )
  })

  it('should include metadata when provided', async () => {
    mockInsert.mockResolvedValue({ error: null })

    await recordLoginEvent({
      userId: 'user-001',
      email: 'test@dxt.com',
      eventType: 'login_success',
      ipAddress: '127.0.0.1',
      userAgent: 'Mozilla/5.0',
      metadata: { mfa_method: 'totp' },
    })

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { mfa_method: 'totp' } }),
    )
  })

  it('should log error but not throw on insert failure', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockInsert.mockResolvedValue({ error: { message: 'DB connection lost' } })

    await expect(
      recordLoginEvent({
        userId: 'user-001',
        email: 'test@dxt.com',
        eventType: 'login_success',
        ipAddress: null,
        userAgent: null,
      }),
    ).resolves.toBeUndefined()

    expect(consoleSpy).toHaveBeenCalledWith(
      '[login-events] Failed to record event:',
      'DB connection lost',
    )
    consoleSpy.mockRestore()
  })
})

describe('getLoginHistory', () => {
  const mockLimit = vi.fn()
  const mockOrder = vi.fn()
  const mockEq = vi.fn()
  const mockSelect = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()

    mockLimit.mockResolvedValue({ data: [DB_ROW], error: null })
    mockOrder.mockReturnValue({ limit: mockLimit })
    mockEq.mockReturnValue({ order: mockOrder })
    mockSelect.mockReturnValue({ eq: mockEq })

    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: mockSelect }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock
    } as any)
  })

  it('should query login events for a specific user', async () => {
    const result = await getLoginHistory('user-001')

    expect(mockSelect).toHaveBeenCalledWith(
      'id, user_id, email, event_type, ip_address, user_agent, metadata, created_at',
    )
    expect(mockEq).toHaveBeenCalledWith('user_id', 'user-001')
    expect(mockOrder).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(mockLimit).toHaveBeenCalledWith(50)
    expect(result).toEqual([
      {
        id: 'evt-001',
        userId: 'user-001',
        email: 'test@dxt.com',
        eventType: 'login_success',
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0',
        metadata: {},
        createdAt: '2026-02-15T10:00:00Z',
      },
    ])
  })

  it('should use custom limit when provided', async () => {
    await getLoginHistory('user-001', 10)

    expect(mockLimit).toHaveBeenCalledWith(10)
  })

  it('should throw on Supabase error', async () => {
    mockLimit.mockResolvedValue({ data: null, error: { message: 'RLS denied' } })

    await expect(getLoginHistory('user-001')).rejects.toThrow()
  })

  it('should return empty array when no events exist', async () => {
    mockLimit.mockResolvedValue({ data: [], error: null })

    const result = await getLoginHistory('user-001')

    expect(result).toEqual([])
  })
})

describe('getClientInfo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should extract IP from x-forwarded-for header', async () => {
    vi.mocked(headers).mockResolvedValue({
      get: (name: string) => {
        if (name === 'x-forwarded-for') return '192.168.1.1, 10.0.0.1'
        if (name === 'user-agent') return 'Mozilla/5.0'
        return null
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Headers mock
    } as any)

    const result = await getClientInfo()

    expect(result).toEqual({
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0',
    })
  })

  it('should return null when headers are missing', async () => {
    vi.mocked(headers).mockResolvedValue({
      get: () => null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Headers mock
    } as any)

    const result = await getClientInfo()

    expect(result).toEqual({ ipAddress: null, userAgent: null })
  })
})
