import 'server-only'

import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ErrorCode } from '@/lib/errors/codes'
import type { User } from '@supabase/supabase-js'

export type Role = 'super_admin' | 'admin' | 'user'

export interface AuthResult {
  user: User
  role: Role
}

const ROLE_HIERARCHY: Record<Role, number> = {
  user: 1,
  admin: 2,
  super_admin: 3,
}

interface MfaCheckResult {
  needsMfaVerification: boolean
  hasVerifiedFactor: boolean
}

async function checkMfaStatus(supabase: Awaited<ReturnType<typeof createClient>>): Promise<MfaCheckResult> {
  const [{ data: aalData }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ])

  return {
    needsMfaVerification: aalData?.currentLevel === 'aal1' && aalData?.nextLevel === 'aal2',
    hasVerifiedFactor: (factors?.totp?.length ?? 0) > 0,
  }
}

/**
 * Server-side auth guard for layout components.
 * Validates user authentication and optionally enforces minimum role.
 *
 * @param minimumRole - Minimum role required to access the route
 * @returns AuthResult with user and role
 * @throws Redirects to /auth/login if not authenticated
 * @throws Redirects to /unauthorized if insufficient role
 */
export async function requireAuth(minimumRole?: Role): Promise<AuthResult> {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect('/auth/login')
  }

  // Banned user session gap: reject even if JWT is still valid
  const bannedUntil = user.banned_until as string | undefined
  if (bannedUntil && new Date(bannedUntil) > new Date()) {
    redirect('/auth/login?error=account_disabled')
  }

  // Verify MFA is complete (AAL2) — prevents bypassing MFA by navigating directly.
  // TECH DEBT D3: Backup code login remains at aal1 (Supabase limitation).
  // RBAC guard workaround is in place. Revisit if Supabase adds native backup code AAL2 support.
  const { needsMfaVerification, hasVerifiedFactor } = await checkMfaStatus(supabase)

  if (needsMfaVerification) {
    redirect('/auth/mfa-verify')
  }

  if (!hasVerifiedFactor) {
    redirect('/auth/mfa-enroll')
  }

  const role = (user.app_metadata?.role as Role) ?? 'user'

  if (minimumRole && ROLE_HIERARCHY[role] < ROLE_HIERARCHY[minimumRole]) {
    redirect('/unauthorized')
  }

  return { user, role }
}

/**
 * Check if a role meets the minimum requirement without redirecting.
 * Useful for conditional UI rendering in Server Components.
 */
export function hasMinimumRole(currentRole: Role, minimumRole: Role): boolean {
  return ROLE_HIERARCHY[currentRole] >= ROLE_HIERARCHY[minimumRole]
}

/**
 * API route auth guard. Returns user/role or error response.
 * Unlike requireAuth(), this does NOT redirect — returns JSON error.
 *
 * @param minimumRole - Minimum role required
 * @returns AuthResult or NextResponse with error
 */
export async function requireApiAuth(
  minimumRole?: Role,
): Promise<AuthResult | NextResponse> {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json(
      { data: null, error: { message: 'Unauthorized', code: ErrorCode.UNAUTHORIZED } },
      { status: 401 },
    )
  }

  // Banned user session gap: reject even if JWT is still valid
  const apiBannedUntil = user.banned_until as string | undefined
  if (apiBannedUntil && new Date(apiBannedUntil) > new Date()) {
    return NextResponse.json(
      { data: null, error: { message: 'Account disabled', code: ErrorCode.FORBIDDEN } },
      { status: 403 },
    )
  }

  // Verify MFA is complete (AAL2) — same enforcement as requireAuth()
  const { needsMfaVerification, hasVerifiedFactor } = await checkMfaStatus(supabase)

  if (needsMfaVerification) {
    return NextResponse.json(
      { data: null, error: { message: 'MFA verification required', code: ErrorCode.FORBIDDEN } },
      { status: 403 },
    )
  }

  if (!hasVerifiedFactor) {
    return NextResponse.json(
      { data: null, error: { message: 'MFA enrollment required', code: ErrorCode.FORBIDDEN } },
      { status: 403 },
    )
  }

  const role = (user.app_metadata?.role as Role) ?? 'user'

  if (minimumRole && ROLE_HIERARCHY[role] < ROLE_HIERARCHY[minimumRole]) {
    return NextResponse.json(
      { data: null, error: { message: 'Forbidden', code: ErrorCode.FORBIDDEN } },
      { status: 403 },
    )
  }

  return { user, role }
}

/**
 * Type guard to check if requireApiAuth result is an error response.
 */
export function isAuthError(result: AuthResult | NextResponse): result is NextResponse {
  return result instanceof NextResponse
}
