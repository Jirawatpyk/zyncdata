import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import { createMockAuth, createMockContactMessageList } from '@/lib/test-utils/mock-factories'

vi.mock('@/lib/auth/guard', () => ({
  requireApiAuth: vi.fn(),
  isAuthError: vi.fn((result) => result instanceof NextResponse),
}))

vi.mock('@/lib/contact/queries', () => ({
  listContactMessages: vi.fn(),
}))

import { GET } from './route'
import { requireApiAuth } from '@/lib/auth/guard'
import { listContactMessages } from '@/lib/contact/queries'

function createRequest(query = '') {
  return new Request(`http://localhost/api/admin/contact-messages${query}`)
}

function unauthorized() {
  return NextResponse.json(
    { data: null, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } },
    { status: 401 },
  )
}

describe('GET /api/admin/contact-messages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(listContactMessages).mockResolvedValue([])
  })

  describe('P0: Critical Invariants', () => {
    it('[P0] MUST call requireApiAuth with "admin" before listing messages', async () => {
      await GET(createRequest())

      expect(requireApiAuth).toHaveBeenCalledTimes(1)
      expect(requireApiAuth).toHaveBeenCalledWith('admin')
      const authOrder = vi.mocked(requireApiAuth).mock.invocationCallOrder[0]
      const listOrder = vi.mocked(listContactMessages).mock.invocationCallOrder[0]
      expect(authOrder).toBeLessThan(listOrder)
    })

    it('[P0] Unauthenticated request MUST return the auth response and not query', async () => {
      const authError = unauthorized()
      vi.mocked(requireApiAuth).mockResolvedValue(authError)

      const response = await GET(createRequest())

      expect(response).toBe(authError)
      expect(response.status).toBe(401)
      expect(listContactMessages).not.toHaveBeenCalled()
    })

    it('[P0] Forbidden request MUST NOT query', async () => {
      const forbidden = NextResponse.json(
        { data: null, error: { message: 'Forbidden', code: 'FORBIDDEN' } },
        { status: 403 },
      )
      vi.mocked(requireApiAuth).mockResolvedValue(forbidden)

      const response = await GET(createRequest())

      expect(response.status).toBe(403)
      expect(listContactMessages).not.toHaveBeenCalled()
    })
  })

  describe('P1: Response contract', () => {
    it('[P1] Success response MUST have { data, error } format', async () => {
      const messages = createMockContactMessageList(2)
      vi.mocked(listContactMessages).mockResolvedValue(messages)

      const response = await GET(createRequest())
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body).toEqual({ data: messages, error: null })
    })

    it('[P1] lists every status when no filter is given', async () => {
      await GET(createRequest())

      expect(listContactMessages).toHaveBeenCalledWith(undefined)
    })

    it('[P1] passes a valid ?status filter through', async () => {
      await GET(createRequest('?status=archived'))

      expect(listContactMessages).toHaveBeenCalledWith('archived')
    })

    it('[P1] rejects an unknown ?status with 400 and does not query', async () => {
      const response = await GET(createRequest('?status=deleted'))
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.data).toBeNull()
      expect(body.error.code).toBe('VALIDATION_ERROR')
      expect(listContactMessages).not.toHaveBeenCalled()
    })

    it('[P1] rejects an empty ?status with 400', async () => {
      const response = await GET(createRequest('?status='))

      expect(response.status).toBe(400)
      expect(listContactMessages).not.toHaveBeenCalled()
    })

    it('[P1] returns 500 without leaking the database error', async () => {
      vi.mocked(listContactMessages).mockRejectedValue(new Error('relation does not exist'))

      const response = await GET(createRequest())
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(body).toEqual({
        data: null,
        error: { message: 'Failed to fetch messages', code: 'INTERNAL_ERROR' },
      })
    })
  })
})
