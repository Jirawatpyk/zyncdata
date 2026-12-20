import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import { createMockAuth, createMockContactMessage } from '@/lib/test-utils/mock-factories'

vi.mock('@/lib/auth/guard', () => ({
  requireApiAuth: vi.fn(),
  isAuthError: vi.fn((result) => result instanceof NextResponse),
}))

vi.mock('@/lib/contact/mutations', () => ({
  updateContactMessageStatus: vi.fn(),
}))

import { PATCH } from './route'
import { requireApiAuth } from '@/lib/auth/guard'
import { updateContactMessageStatus } from '@/lib/contact/mutations'

const MESSAGE_ID = 'c0a8012e-7f3b-4c5d-9e6f-1a2b3c4d5e6f'

function createRequest(body: unknown, raw = false) {
  return new Request(`http://localhost/api/admin/contact-messages/${MESSAGE_ID}`, {
    method: 'PATCH',
    body: raw ? (body as string) : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

function routeParams(id = MESSAGE_ID) {
  return { params: Promise.resolve({ id }) }
}

describe('PATCH /api/admin/contact-messages/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(requireApiAuth).mockResolvedValue(createMockAuth())
    vi.mocked(updateContactMessageStatus).mockResolvedValue(
      createMockContactMessage({ id: MESSAGE_ID, status: 'read' }),
    )
  })

  describe('P0: Critical Invariants', () => {
    it('[P0] MUST call requireApiAuth with "admin" before updating', async () => {
      await PATCH(createRequest({ status: 'read' }), routeParams())

      expect(requireApiAuth).toHaveBeenCalledTimes(1)
      expect(requireApiAuth).toHaveBeenCalledWith('admin')
      const authOrder = vi.mocked(requireApiAuth).mock.invocationCallOrder[0]
      const updateOrder = vi.mocked(updateContactMessageStatus).mock.invocationCallOrder[0]
      expect(authOrder).toBeLessThan(updateOrder)
    })

    it('[P0] Unauthenticated request MUST return 401 and not update', async () => {
      const authError = NextResponse.json(
        { data: null, error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } },
        { status: 401 },
      )
      vi.mocked(requireApiAuth).mockResolvedValue(authError)

      const response = await PATCH(createRequest({ status: 'read' }), routeParams())

      expect(response).toBe(authError)
      expect(updateContactMessageStatus).not.toHaveBeenCalled()
    })

    it('[P0] Forbidden request MUST return 403 and not update', async () => {
      const forbidden = NextResponse.json(
        { data: null, error: { message: 'Forbidden', code: 'FORBIDDEN' } },
        { status: 403 },
      )
      vi.mocked(requireApiAuth).mockResolvedValue(forbidden)

      const response = await PATCH(createRequest({ status: 'read' }), routeParams())

      expect(response.status).toBe(403)
      expect(updateContactMessageStatus).not.toHaveBeenCalled()
    })
  })

  describe('P1: Validation and response contract', () => {
    it('[P1] updates the status and returns { data, error }', async () => {
      const response = await PATCH(createRequest({ status: 'read' }), routeParams())
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(updateContactMessageStatus).toHaveBeenCalledWith(MESSAGE_ID, 'read')
      expect(body).toEqual({
        data: createMockContactMessage({ id: MESSAGE_ID, status: 'read' }),
        error: null,
      })
    })

    it('[P1] rejects a non-uuid id with 400 and does not update', async () => {
      const response = await PATCH(createRequest({ status: 'read' }), routeParams('not-a-uuid'))
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body).toEqual({
        data: null,
        error: { message: 'Invalid message id', code: 'VALIDATION_ERROR' },
      })
      expect(updateContactMessageStatus).not.toHaveBeenCalled()
    })

    it('[P1] rejects an unknown status with 400 and does not update', async () => {
      const response = await PATCH(createRequest({ status: 'deleted' }), routeParams())
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toEqual({
        message: 'Status must be new, read or archived',
        code: 'VALIDATION_ERROR',
      })
      expect(updateContactMessageStatus).not.toHaveBeenCalled()
    })

    it('[P1] rejects a missing status with 400', async () => {
      const response = await PATCH(createRequest({}), routeParams())

      expect(response.status).toBe(400)
      expect(updateContactMessageStatus).not.toHaveBeenCalled()
    })

    it('[P1] rejects a malformed JSON body with 400', async () => {
      const response = await PATCH(createRequest('{not json', true), routeParams())
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error.code).toBe('VALIDATION_ERROR')
      expect(updateContactMessageStatus).not.toHaveBeenCalled()
    })

    it('[P1] returns 404 when no message was updated', async () => {
      vi.mocked(updateContactMessageStatus).mockResolvedValue(null)

      const response = await PATCH(createRequest({ status: 'archived' }), routeParams())
      const body = await response.json()

      expect(response.status).toBe(404)
      expect(body).toEqual({
        data: null,
        error: { message: 'Message not found', code: 'NOT_FOUND' },
      })
    })

    it('[P1] returns 500 without leaking the database error', async () => {
      vi.mocked(updateContactMessageStatus).mockRejectedValue(new Error('permission denied'))

      const response = await PATCH(createRequest({ status: 'read' }), routeParams())
      const body = await response.json()

      expect(response.status).toBe(500)
      expect(body).toEqual({
        data: null,
        error: { message: 'Failed to update message', code: 'INTERNAL_ERROR' },
      })
    })
  })
})
