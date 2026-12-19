'use server'

import { redirect } from 'next/navigation'
import { isRedirectError } from 'next/dist/client/components/redirect-error'
import { loginSchema } from '@/lib/validations/auth'
import { signInWithEmail, getMfaStatus } from '@/lib/auth/queries'
import { getLoginRatelimit } from '@/lib/ratelimit/login'
import { safeLimit } from '@/lib/ratelimit/safe-limit'
import { headers } from 'next/headers'
import { recordLoginEvent, getClientInfo } from '@/lib/users/login-events'
import { DEFAULT_AFTER_LOGIN, safeNextPath, withNextParam } from '@/lib/auth/safe-next'

export type LoginState = {
  error: string | null
  rateLimited: boolean
}

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  // Rate limit check
  const headerStore = await headers()
  const ip = headerStore.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  const { success } = await safeLimit(getLoginRatelimit, ip)
  if (!success) {
    return { error: 'Too many login attempts. Please try again later.', rateLimited: true }
  }

  // Validate input
  const raw = { email: formData.get('email'), password: formData.get('password') }
  const parsed = loginSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message, rateLimited: false }
  }

  // Return target (hidden field from LoginForm): only a safe same-origin path survives
  const next = safeNextPath(formData.get('next'))

  const clientInfo = await getClientInfo()

  // Attempt sign in + check MFA status
  try {
    await signInWithEmail(parsed.data.email, parsed.data.password)

    // Check MFA status after successful login
    const { hasNoFactors, needsMfaVerification } = await getMfaStatus()
    // The next survives the MFA hop as a query param (re-checked by each MFA page)
    if (hasNoFactors) {
      redirect(withNextParam('/auth/mfa-enroll', next))
    } else if (needsMfaVerification) {
      redirect(withNextParam('/auth/mfa-verify', next))
    } else {
      redirect(next ?? DEFAULT_AFTER_LOGIN)
    }
  } catch (err) {
    // redirect() throws a NEXT_REDIRECT error — rethrow it
    if (isRedirectError(err)) {
      throw err
    }
    // Banned users get a specific message (AC 6-4.2)
    if (err instanceof Error && err.message.toLowerCase().includes('banned')) {
      recordLoginEvent({
        userId: null,
        email: parsed.data.email,
        eventType: 'login_failure',
        ...clientInfo,
        metadata: { reason: 'account_disabled' },
      }).catch(() => { /* silent */ })
      return { error: 'Account disabled. Contact your administrator.', rateLimited: false }
    }
    // All other auth/MFA errors → generic message (no credential enumeration)
    recordLoginEvent({
      userId: null,
      email: parsed.data.email,
      eventType: 'login_failure',
      ...clientInfo,
      metadata: { reason: 'invalid_credentials' },
    }).catch(() => { /* silent */ })
    return { error: 'Invalid email or password', rateLimited: false }
  }
}
