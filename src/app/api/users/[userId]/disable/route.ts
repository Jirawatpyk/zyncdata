import { NextResponse } from 'next/server'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { disableCmsUser, LastSuperAdminError } from '@/lib/users/mutations'
import { ErrorCode } from '@/lib/errors/codes'

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const auth = await requireApiAuth('super_admin')
  if (isAuthError(auth)) return auth

  const { userId } = await params

  try {
    const result = await disableCmsUser(userId, auth.user.id)
    return NextResponse.json({ data: result, error: null })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'

    if (message === 'Cannot modify your own account') {
      return NextResponse.json(
        { data: null, error: { message, code: ErrorCode.CONFLICT } },
        { status: 409 },
      )
    }

    if (error instanceof LastSuperAdminError) {
      return NextResponse.json(
        { data: null, error: { message: error.message, code: ErrorCode.CONFLICT } },
        { status: 409 },
      )
    }

    if (message === 'User not found') {
      return NextResponse.json(
        { data: null, error: { message, code: ErrorCode.NOT_FOUND } },
        { status: 404 },
      )
    }

    return NextResponse.json(
      { data: null, error: { message: 'Failed to disable user', code: ErrorCode.INTERNAL_ERROR } },
      { status: 500 },
    )
  }
}
