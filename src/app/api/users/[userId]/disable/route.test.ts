import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import { POST } from './route'
import { LastSuperAdminError } from '@/lib/users/mutations'
import { createMockAuth } from '@/lib/test-utils/mock-factories'

const mockRequireApiAuth = vi.fn()
const mockIsAuthError = vi.fn()
const mockDisableCmsUser = vi.fn()

vi.mock('@/lib/auth/guard', () => ({
  requireApiAuth: () => mockRequireApiAuth(),
  isAuthError: (result: unknown) => mockIsAuthError(result),
}))

vi.mock('@/lib/users/mutations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/users/mutations')>()
  return {
    ...actual,
    disableCmsUser: (...args: unknown[]) => mockDisableCmsUser(...args),
  }
})

function createParams(userId: string): Promise<{ userId: string }> {
  return Promise.resolve({ userId })
}

describe('POST /api/users/[userId]/disable', () => {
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

    const request = new Request('http://localhost/api/users/user-002/disable', { method: 'POST' })
    const response = await POST(request, { params: createParams('user-002') })

    expect(response).toBe(authErrorResponse)
    expect(mockDisableCmsUser).not.toHaveBeenCalled()
  })

  it('should disable user and return 200 on success', async () => {
    const disabledUser = {
      id: 'user-002',
      email: 'target@dxt.com',
      role: 'admin',
      isConfirmed: true,
      isActive: false,
      deletedAt: null,
      lastSignInAt: null,
      createdAt: '2026-01-01T00:00:00Z',
    }
    mockRequireApiAuth.mockResolvedValue(createMockAuth({ role: 'super_admin' }))
    mockIsAuthError.mockReturnValue(false)
    mockDisableCmsUser.mockResolvedValue(disabledUser)

    const request = new Request('http://localhost/api/users/user-002/disable', { method: 'POST' })
    const response = await POST(request, { params: createParams('user-002') })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({ data: disabledUser, error: null })
    expect(mockDisableCmsUser).toHaveBeenCalledWith('user-002', 'user-123')
  })

  it('should return 409 for self-action', async () => {
    mockRequireApiAuth.mockResolvedValue(
      createMockAuth({ user: { id: 'user-002' } as never, role: 'super_admin' }),
    )
    mockIsAuthError.mockReturnValue(false)
    mockDisableCmsUser.mockRejectedValue(new Error('Cannot modify your own account'))

    const request = new Request('http://localhost/api/users/user-002/disable', { method: 'POST' })
    const response = await POST(request, { params: createParams('user-002') })
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error.message).toBe('Cannot modify your own account')
    expect(body.error.code).toBe('CONFLICT')
  })

  it('should return 409 for last super admin', async () => {
    mockRequireApiAuth.mockResolvedValue(createMockAuth({ role: 'super_admin' }))
    mockIsAuthError.mockReturnValue(false)
    mockDisableCmsUser.mockRejectedValue(new LastSuperAdminError())

    const request = new Request('http://localhost/api/users/sa-only/disable', { method: 'POST' })
    const response = await POST(request, { params: createParams('sa-only') })
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error.message).toBe('At least one Super Admin is required')
    expect(body.error.code).toBe('CONFLICT')
  })

  it('should return 500 for unexpected errors', async () => {
    mockRequireApiAuth.mockResolvedValue(createMockAuth({ role: 'super_admin' }))
    mockIsAuthError.mockReturnValue(false)
    mockDisableCmsUser.mockRejectedValue(new Error('Database error'))

    const request = new Request('http://localhost/api/users/user-002/disable', { method: 'POST' })
    const response = await POST(request, { params: createParams('user-002') })
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body.error.code).toBe('INTERNAL_ERROR')
  })
})
