import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentUser, getMfaStatus } from '@/lib/auth/queries'
import { DEFAULT_AFTER_LOGIN, safeNextPath, withNextParam } from '@/lib/auth/safe-next'
import LoginForm from './_components/LoginForm'

export const metadata = {
  title: 'Login | zyncdata',
  description: 'Sign in to the zyncdata CMS',
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const user = await getCurrentUser()
  if (user) {
    // Already has a session: finish MFA first (as loginAction does), carrying the return target,
    // so a landing card's sign-in never loops an aal1 session back to the signed-out landing.
    // Then straight to the return target when it is safe, else the default.
    // An unreadable session (assurance level throws) falls through to the form.
    const next = safeNextPath((await searchParams).next)
    const mfa = await getMfaStatus().catch(() => null)
    if (mfa) {
      if (mfa.hasNoFactors) redirect(withNextParam('/auth/mfa-enroll', next))
      if (mfa.needsMfaVerification) redirect(withNextParam('/auth/mfa-verify', next))
      redirect(next ?? DEFAULT_AFTER_LOGIN)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  )
}
