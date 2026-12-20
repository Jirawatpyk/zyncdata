import { NextResponse } from 'next/server'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { listContactMessages } from '@/lib/contact/queries'
import { contactStatusSchema } from '@/lib/validations/contact'
import { ErrorCode } from '@/lib/errors/codes'

/** GET /api/admin/contact-messages[?status=new|read|archived] — newest first */
export async function GET(request: Request) {
  const auth = await requireApiAuth('admin')
  if (isAuthError(auth)) return auth

  const statusParam = new URL(request.url).searchParams.get('status')
  const status = statusParam === null ? null : contactStatusSchema.safeParse(statusParam)

  if (status && !status.success) {
    return NextResponse.json(
      {
        data: null,
        error: {
          message: status.error.issues[0]?.message ?? 'Invalid status',
          code: ErrorCode.VALIDATION_ERROR,
        },
      },
      { status: 400 },
    )
  }

  try {
    const messages = await listContactMessages(status?.data)
    return NextResponse.json({ data: messages, error: null })
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Failed to fetch messages', code: ErrorCode.INTERNAL_ERROR } },
      { status: 500 },
    )
  }
}
