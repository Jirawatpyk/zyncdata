import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import { POST } from './route'
import { createMockAuth } from '@/lib/test-utils/mock-factories'

const mockRequireApiAuth = vi.fn()
const mockIsAuthError = vi.fn()
const mockEnableCmsUser = vi.fn()

vi.mock('@/lib/auth/guard', () => ({
  requireApiAuth: () => mockRequireApiAuth(),
  isAuthError: (result: unknown) => mockIsAuthError(result),
}))

vi.mock('@/lib/users/mutations', () => ({
  enableCmsUser: (...args: unknown[]) => mockEnableCmsUser(...args),
}))

function createParams(userId: string): Promise<{ userId: string }> {
  return Promise.resolve({ userId })
}

describe('POST /api/users/[userId]/enable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should return 401 when not authenticated', async () => {
    const authErrorResponse = NextResponse.json(
      { data: null, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } },
      { status: 401 },
    )
    mockRequireApiAuth.mockResolvedValue(authErrorResponse)
    mockIsAuthError.mockReturnValue(true)

    const request = new Request('http://localhost/api/users/user-002/enable', { method: 'POST' })
    const response = await POST(request, { params: createParams('user-002') })

    expect(response).toBe(authErrorResponse)
    expect(mockEnableCmsUser).not.toHaveBeenCalled()
  })

  it('should enable user and return 200 on success', async () => {
    const enabledUser = {
      id: 'user-002',
      email: 'target@dxt.com',
      role: 'admin',
      isConfirmed: true,
      isActive: true,
      deletedAt: null,
      lastSignInAt: null,
      createdAt: '2026-01-01T00:00:00Z',
    }
    mockRequireApiAuth.mockResolvedValue(createMockAuth({ role: 'super_admin' }))
    mockIsAuthError.mockReturnValue(false)
    mockEnableCmsUser.mockResolvedValue(enabledUser)

    const request = new Request('http://localhost/api/users/user-002/enable', { method: 'POST' })
    const response = await POST(request, { params: createParams('user-002') })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({ data: enabledUser, error: null })
    expect(mockEnableCmsUser).toHaveBeenCalledWith('user-002')
  })

  it('should return 404 when user not found', async () => {
    mockRequireApiAuth.mockResolvedValue(createMockAuth({ role: 'super_admin' }))
    mockIsAuthError.mockReturnValue(false)
    mockEnableCmsUser.mockRejectedValue(new Error('User not found'))

    const request = new Request('http://localhost/api/users/bad-id/enable', { method: 'POST' })
    const response = await POST(request, { params: createParams('bad-id') })
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body.error.message).toBe('User not found')
    expect(body.error.code).toBe('NOT_FOUND')
  })

  it('should return 500 for unexpected errors', async () => {
    mockRequireApiAuth.mockResolvedValue(createMockAuth({ role: 'super_admin' }))
    mockIsAuthError.mockReturnValue(false)
    mockEnableCmsUser.mockRejectedValue(new Error('Database error'))

    const request = new Request('http://localhost/api/users/user-002/enable', { method: 'POST' })
    const response = await POST(request, { params: createParams('user-002') })
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body.error.code).toBe('INTERNAL_ERROR')
  })
})
