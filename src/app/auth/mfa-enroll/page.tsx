import { redirect } from 'next/navigation'
import { getCurrentUser, getMfaStatus } from '@/lib/auth/queries'
import { DEFAULT_AFTER_LOGIN, safeNextPath, withNextParam } from '@/lib/auth/safe-next'
import MfaEnrollForm from './_components/MfaEnrollForm'

export const metadata = {
  title: 'MFA Setup | zyncdata',
  description: 'Set up multi-factor authentication for your account',
}

export default async function MfaEnrollPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  // The sign-in return target survives the MFA hop; re-checked at every hop
  const next = safeNextPath((await searchParams).next)
  const user = await getCurrentUser()
  if (!user) redirect(withNextParam('/auth/login', next))

  const { hasNoFactors, needsMfaVerification } = await getMfaStatus()
  if (!hasNoFactors && needsMfaVerification) redirect(withNextParam('/auth/mfa-verify', next))
  if (!hasNoFactors && !needsMfaVerification) redirect(next ?? DEFAULT_AFTER_LOGIN)

  return (
    <main className="flex min-h-screen items-center justify-center">
      <MfaEnrollForm next={next} />
    </main>
  )
}
