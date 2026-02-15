import 'server-only'
import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/service'
import { createClient } from '@/lib/supabase/server'
import { toCamelCase } from '@/lib/utils/transform'
import { loginEventSchema, type LoginEvent, type LoginEventType } from '@/lib/validations/user'
import type { Json } from '@/types/database'
import { z } from 'zod'

interface RecordLoginEventParams {
  userId: string | null
  email: string
  eventType: LoginEventType
  ipAddress: string | null
  userAgent: string | null
  metadata?: Record<string, string>
}

const LOGIN_EVENT_SELECT = 'id, user_id, email, event_type, ip_address, user_agent, metadata, created_at'

export async function recordLoginEvent(params: RecordLoginEventParams): Promise<void> {
  const supabase = createServiceClient()

  const { error } = await supabase.from('login_events').insert({
    user_id: params.userId,
    email: params.email,
    event_type: params.eventType,
    ip_address: params.ipAddress,
    user_agent: params.userAgent,
    metadata: (params.metadata ?? {}) as Json,
  })

  if (error) {
    console.error('[login-events] Failed to record event:', error.message)
  }
}

export async function getLoginHistory(userId: string, limit = 50): Promise<LoginEvent[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('login_events')
    .select(LOGIN_EVENT_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error

  return z.array(loginEventSchema).parse(data.map((row) => toCamelCase<LoginEvent>(row)))
}

export async function getClientInfo(): Promise<{ ipAddress: string | null; userAgent: string | null }> {
  const headersList = await headers()
  return {
    ipAddress: headersList.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
    userAgent: headersList.get('user-agent') || null,
  }
}
