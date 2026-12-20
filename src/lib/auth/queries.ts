import { cache } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export async function signInWithEmail(email: string, password: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export async function getMfaStatus() {
  const supabase = await createClient()
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  const { data: factors } = await supabase.auth.mfa.listFactors()

  const hasNoFactors = !factors?.totp?.length
  const needsMfaVerification = aalData?.currentLevel === 'aal1' && aalData?.nextLevel === 'aal2'

  return { hasNoFactors, needsMfaVerification, aalData, factors }
}

/**
 * The signed-in user, or null. Wrapped in React.cache() so the public layout and page
 * share one auth call per request (outside a React render it simply calls through).
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) return null
  return user
})

/** A user who has finished sign-in: an aal2 session and a verified TOTP factor (as requireAuth asks) */
export function hasCompletedMfa(user: User, currentLevel: string | null | undefined): boolean {
  return currentLevel === 'aal2' && !!user.factors?.some((f) => f.factor_type === 'totp' && f.status === 'verified')
}

/**
 * The visitor the public landing treats as signed in, or null. A session that has a password but
 * has not finished MFA (aal1: enrolment or verification still due, or a backup-code login, which
 * Supabase leaves at aal1) counts as signed out, so it sees no system URLs. Fails closed: any
 * error reading the assurance level means signed out. The level comes from the session's access
 * token, which getCurrentUser() has just validated with the auth server; the factors come from
 * that server-validated user, never from the cookie. React.cache()d like getCurrentUser, and
 * signed-out visitors cost no extra auth call.
 */
export const getLandingViewer = cache(async (): Promise<User | null> => {
  const user = await getCurrentUser()
  if (!user) return null
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (error || !hasCompletedMfa(user, data?.currentLevel)) return null
    return user
  } catch {
    return null
  }
})
