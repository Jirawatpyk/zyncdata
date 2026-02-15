import { NextResponse } from 'next/server'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { getLoginHistory } from '@/lib/users/login-events'
import { ErrorCode } from '@/lib/errors/codes'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const auth = await requireApiAuth('super_admin')
  if (isAuthError(auth)) return auth

  const { userId } = await params

  const { searchParams } = new URL(request.url)
  const limitParam = searchParams.get('limit')
  const limit = Math.min(Math.max(Number(limitParam) || 50, 1), 100)

  try {
    const events = await getLoginHistory(userId, limit)
    return NextResponse.json({ data: events, error: null })
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Failed to fetch login history', code: ErrorCode.INTERNAL_ERROR } },
      { status: 500 },
    )
  }
}
