import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import { GET } from './route'
import { createMockAuth, createMockLoginEventList } from '@/lib/test-utils/mock-factories'

const mockRequireApiAuth = vi.fn()
const mockIsAuthError = vi.fn()
const mockGetLoginHistory = vi.fn()

vi.mock('server-only', () => ({}))

vi.mock('@/lib/auth/guard', () => ({
  requireApiAuth: () => mockRequireApiAuth(),
  isAuthError: (result: unknown) => mockIsAuthError(result),
}))

vi.mock('@/lib/users/login-events', () => ({
  getLoginHistory: (...args: unknown[]) => mockGetLoginHistory(...args),
}))

function createRequest(limit?: number): Request {
  const url = limit
    ? `http://localhost/api/users/user-001/login-history?limit=${limit}`
    : 'http://localhost/api/users/user-001/login-history'
  return new Request(url, { method: 'GET' })
}

function createParams(userId: string): Promise<{ userId: string }> {
  return Promise.resolve({ userId })
}

describe('GET /api/users/[userId]/login-history', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireApiAuth.mockResolvedValue(createMockAuth({ role: 'super_admin' }))
    mockIsAuthError.mockReturnValue(false)
  })

  it('should return login history for valid request', async () => {
    const events = createMockLoginEventList(3)
    mockGetLoginHistory.mockResolvedValue(events)

    const response = await GET(createRequest(), { params: createParams('user-001') })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.data).toHaveLength(3)
    expect(body.error).toBeNull()
    expect(mockGetLoginHistory).toHaveBeenCalledWith('user-001', 50)
  })

  it('should return 401 when not authenticated', async () => {
    const authError = NextResponse.json(
      { data: null, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } },
      { status: 401 },
    )
    mockRequireApiAuth.mockResolvedValue(authError)
    mockIsAuthError.mockReturnValue(true)

    const response = await GET(createRequest(), { params: createParams('user-001') })

    expect(response).toBe(authError)
    expect(mockGetLoginHistory).not.toHaveBeenCalled()
  })

  it('should return 500 on server error', async () => {
    mockGetLoginHistory.mockRejectedValue(new Error('DB error'))

    const response = await GET(createRequest(), { params: createParams('user-001') })
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body.error.code).toBe('INTERNAL_ERROR')
  })

  it('should use custom limit from query param', async () => {
    mockGetLoginHistory.mockResolvedValue([])

    await GET(createRequest(10), { params: createParams('user-001') })

    expect(mockGetLoginHistory).toHaveBeenCalledWith('user-001', 10)
  })

  it('should cap limit at 100', async () => {
    mockGetLoginHistory.mockResolvedValue([])

    await GET(createRequest(999), { params: createParams('user-001') })

    expect(mockGetLoginHistory).toHaveBeenCalledWith('user-001', 100)
  })
})
