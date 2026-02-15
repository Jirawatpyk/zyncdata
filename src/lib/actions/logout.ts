'use server'

import 'server-only'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { recordLoginEvent, getClientInfo } from '@/lib/users/login-events'

export async function logoutAction(): Promise<never> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (user) {
    const clientInfo = await getClientInfo()
    recordLoginEvent({
      userId: user.id,
      email: user.email ?? '',
      eventType: 'logout',
      ...clientInfo,
    }).catch(() => { /* silent */ })
  }

  // signOut() with default scope='global' revokes ALL sessions across devices
  // @supabase/ssr automatically clears session cookies via setAll() callback
  try {
    await supabase.auth.signOut()
  } catch {
    // Even if Supabase API fails (network error, downtime), still proceed
    // with redirect — user should NEVER be stuck on a protected page.
    // @supabase/ssr cookie clearing via setAll() happens regardless.
  }

  // Bust Next.js full-route cache so stale authenticated pages are not served
  revalidatePath('/', 'layout')

  redirect('/auth/login')
}
