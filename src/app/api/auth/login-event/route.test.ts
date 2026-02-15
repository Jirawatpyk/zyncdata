import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockGetUser = vi.fn()
const mockRecordLoginEvent = vi.fn()

vi.mock('server-only', () => ({}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () =>
    Promise.resolve({
      auth: { getUser: mockGetUser },
    }),
}))

vi.mock('@/lib/users/login-events', () => ({
  recordLoginEvent: (...args: unknown[]) => mockRecordLoginEvent(...args),
}))

import { POST } from './route'

function createRequest(body: unknown): Request {
  return new Request('http://localhost/api/auth/login-event', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': '192.168.1.1',
      'user-agent': 'TestBrowser',
    },
    body: JSON.stringify(body),
  })
}

describe('POST /api/auth/login-event', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'user-001', email: 'admin@dxt.com' } },
      error: null,
    })
    mockRecordLoginEvent.mockResolvedValue(undefined)
  })

  it('should record login event and return success', async () => {
    const request = createRequest({ eventType: 'login_success', metadata: { mfa_method: 'totp' } })
    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({ data: { recorded: true }, error: null })
    expect(mockRecordLoginEvent).toHaveBeenCalledWith({
      userId: 'user-001',
      email: 'admin@dxt.com',
      eventType: 'login_success',
      ipAddress: '192.168.1.1',
      userAgent: 'TestBrowser',
      metadata: { mfa_method: 'totp' },
    })
  })

  it('should return 401 when not authenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'No session' } })

    const request = createRequest({ eventType: 'login_success' })
    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(body.error.code).toBe('UNAUTHORIZED')
    expect(mockRecordLoginEvent).not.toHaveBeenCalled()
  })

  it('should return 400 for invalid event type', async () => {
    const request = createRequest({ eventType: 'logout' })
    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(mockRecordLoginEvent).not.toHaveBeenCalled()
  })

  it('should return 500 when recordLoginEvent throws', async () => {
    mockRecordLoginEvent.mockRejectedValue(new Error('DB error'))

    const request = createRequest({ eventType: 'mfa_failure' })
    const response = await POST(request)
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body.error.code).toBe('INTERNAL_ERROR')
  })
})
