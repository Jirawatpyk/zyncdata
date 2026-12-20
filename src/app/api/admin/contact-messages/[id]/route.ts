import { NextResponse } from 'next/server'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { updateContactMessageStatus } from '@/lib/contact/mutations'
import {
  contactMessageIdSchema,
  updateContactMessageStatusSchema,
} from '@/lib/validations/contact'
import { ErrorCode } from '@/lib/errors/codes'

function validationError(message: string) {
  return NextResponse.json(
    { data: null, error: { message, code: ErrorCode.VALIDATION_ERROR } },
    { status: 400 },
  )
}

/** PATCH /api/admin/contact-messages/[id] with body { status } */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiAuth('admin')
  if (isAuthError(auth)) return auth

  const { id } = await params
  const parsedId = contactMessageIdSchema.safeParse(id)
  if (!parsedId.success) {
    return validationError(parsedId.error.issues[0]?.message ?? 'Invalid message id')
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return validationError('Invalid JSON body')
  }

  const parsedBody = updateContactMessageStatusSchema.safeParse(body)
  if (!parsedBody.success) {
    return validationError(parsedBody.error.issues[0]?.message ?? 'Invalid status')
  }

  try {
    const updated = await updateContactMessageStatus(parsedId.data, parsedBody.data.status)
    if (!updated) {
      return NextResponse.json(
        { data: null, error: { message: 'Message not found', code: ErrorCode.NOT_FOUND } },
        { status: 404 },
      )
    }
    return NextResponse.json({ data: updated, error: null })
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Failed to update message', code: ErrorCode.INTERNAL_ERROR } },
      { status: 500 },
    )
  }
}
