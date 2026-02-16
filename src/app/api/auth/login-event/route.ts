import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { recordLoginEvent } from '@/lib/users/login-events'
import { ErrorCode } from '@/lib/errors/codes'
import { z } from 'zod'

const requestBodySchema = z.object({
  eventType: z.enum(['login_success', 'mfa_failure']),
  metadata: z.record(z.string(), z.string()).optional(),
})

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json(
      { data: null, error: { message: 'Unauthorized', code: ErrorCode.UNAUTHORIZED } },
      { status: 401 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid request body', code: ErrorCode.VALIDATION_ERROR } },
      { status: 400 },
    )
  }

  const parsed = requestBodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid event type', code: ErrorCode.VALIDATION_ERROR } },
      { status: 400 },
    )
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null
  const userAgent = request.headers.get('user-agent') || null

  try {
    await recordLoginEvent({
      userId: user.id,
      email: user.email ?? '',
      eventType: parsed.data.eventType,
      ipAddress: ip,
      userAgent,
      metadata: parsed.data.metadata,
    })

    return NextResponse.json({ data: { recorded: true }, error: null })
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Failed to record event', code: ErrorCode.INTERNAL_ERROR } },
      { status: 500 },
    )
  }
}
