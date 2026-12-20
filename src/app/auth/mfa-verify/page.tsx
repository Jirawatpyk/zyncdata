import { redirect } from 'next/navigation'
import { getCurrentUser, getMfaStatus } from '@/lib/auth/queries'
import { DEFAULT_AFTER_LOGIN, safeNextPath, withNextParam } from '@/lib/auth/safe-next'
import MfaVerifyForm from './_components/MfaVerifyForm'

export const metadata = {
  title: 'Verify Identity - zyncdata',
}

export default async function MfaVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  // The sign-in return target survives the MFA hop; re-checked at every hop
  const next = safeNextPath((await searchParams).next)
  const user = await getCurrentUser()
  if (!user) {
    redirect(withNextParam('/auth/login', next))
  }

  const { hasNoFactors, needsMfaVerification } = await getMfaStatus()

  // If no MFA factors, user needs to enroll first
  if (hasNoFactors) {
    redirect(withNextParam('/auth/mfa-enroll', next))
  }

  // If already aal2, go to dashboard
  if (!needsMfaVerification) {
    redirect(next ?? DEFAULT_AFTER_LOGIN)
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <MfaVerifyForm next={next} />
    </main>
  )
}
