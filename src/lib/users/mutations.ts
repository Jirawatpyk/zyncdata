import 'server-only'

import { createServiceClient } from '@/lib/supabase/service'
import { transformAuthUser } from '@/lib/users/queries'
import type { CreateUserInput, CmsUser, UpdateUserRoleInput } from '@/lib/validations/user'

/**
 * Send a password reset email to a CMS user via Supabase Auth.
 * Uses service client (implicit flow) — MUST NOT use SSR server client (PKCE breaks admin-triggered resets).
 *
 * @param userId - The user ID to reset password for
 * @returns { email } on success (used by toast)
 * @throws Error with "User not found" if userId doesn't exist
 * @throws Error with "Failed to send password reset email" if email delivery fails
 */
export async function resetCmsUserPassword(userId: string): Promise<{ email: string }> {
  const serviceClient = createServiceClient()

  // Step 1: Look up user email from userId
  const { data: userData, error: getUserError } = await serviceClient.auth.admin.getUserById(userId)

  if (getUserError || !userData.user) {
    throw new Error('User not found')
  }

  const email = userData.user.email
  if (!email) {
    throw new Error('User not found')
  }

  // Step 2: Send password reset email (implicit flow — no code_challenge)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (!siteUrl) {
    console.warn('[users] NEXT_PUBLIC_SITE_URL is not configured — password reset redirect may fail')
  }
  const { error: resetError } = await serviceClient.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl ?? ''}/auth/update-password`,
  })

  if (resetError) {
    throw new Error(`Failed to send password reset email: ${resetError.message}`)
  }

  return { email }
}

/** Typed error for last-super-admin protection (caught by route handler) */
export class LastSuperAdminError extends Error {
  constructor() {
    super('At least one Super Admin is required')
    this.name = 'LastSuperAdminError'
  }
}

/**
 * Count active (unbanned) super admins. Used by last-super-admin guard.
 * Excludes banned users to prevent system lockout edge case.
 */
async function countActiveSuperAdmins(
  serviceClient: ReturnType<typeof createServiceClient>,
): Promise<number> {
  const { data: { users } } = await serviceClient.auth.admin.listUsers()
  return users.filter(
    (u) =>
      u.app_metadata?.role === 'super_admin' &&
      (!u.banned_until || new Date(u.banned_until as string) <= new Date()),
  ).length
}

/**
 * Create a new CMS user via Supabase Auth Admin API.
 * Two-step flow: createUser (with role in app_metadata) → inviteUserByEmail.
 *
 * @throws Error with "already exists" message for duplicate emails (→ CONFLICT)
 */
export async function createCmsUser(input: CreateUserInput): Promise<CmsUser> {
  const serviceClient = createServiceClient()

  // Step 1: Create user with role in app_metadata
  const { data: createData, error: createError } = await serviceClient.auth.admin.createUser({
    email: input.email,
    app_metadata: { role: input.role },
    email_confirm: false, // User must confirm via invite link
  })

  if (createError) {
    // Supabase Auth returns specific error for duplicate email
    if (
      createError.message.includes('already been registered') ||
      createError.message.includes('already exists')
    ) {
      throw new Error('A user with this email already exists')
    }
    throw new Error(`Failed to create user: ${createError.message}`)
  }

  if (!createData.user) {
    throw new Error('Failed to create user: no user returned')
  }

  // Step 2: Send invite email (user sets own password)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (!siteUrl) {
    console.warn('[users] NEXT_PUBLIC_SITE_URL is not configured — invite redirect may fail')
  }

  const { error: inviteError } = await serviceClient.auth.admin.inviteUserByEmail(input.email, {
    redirectTo: `${siteUrl ?? ''}/auth/login`,
  })

  if (inviteError) {
    // User was created but invite failed — log but don't throw
    // The user appears in the list as "Invited" and can be re-invited later
    console.warn('[users] Invite email failed for:', input.email, inviteError.message)
  }

  return transformAuthUser(createData.user)
}

/**
 * Update a CMS user's role via Supabase Auth Admin API.
 * Enforces last-super-admin protection server-side.
 *
 * @param userId - The user ID to update
 * @param currentRole - The user's current role (used for last-super-admin check)
 * @param input - The new role to assign
 * @throws LastSuperAdminError if demoting the last super admin
 * @throws Error with "Failed to update user role" for Supabase API errors
 */
export async function updateCmsUserRole(
  userId: string,
  currentRole: string,
  input: UpdateUserRoleInput,
): Promise<CmsUser> {
  const serviceClient = createServiceClient()

  // Last Super Admin check: only when demoting FROM super_admin
  if (currentRole === 'super_admin' && input.role !== 'super_admin') {
    if (await countActiveSuperAdmins(serviceClient) <= 1) {
      throw new LastSuperAdminError()
    }
  }

  const { data, error } = await serviceClient.auth.admin.updateUserById(userId, {
    app_metadata: { role: input.role },
  })

  if (error) {
    throw new Error(`Failed to update user role: ${error.message}`)
  }

  return transformAuthUser(data.user)
}

/**
 * Disable a CMS user by banning them via Supabase Auth Admin API.
 * Sets ban_duration to ~100 years, effectively blocking login.
 *
 * @param userId - The user ID to disable
 * @param currentAuthUserId - The ID of the authenticated admin (for self-action guard)
 * @throws Error with "Cannot modify your own account" for self-action
 * @throws LastSuperAdminError if disabling the last super admin
 * @throws Error with "User not found" if userId doesn't exist
 */
export async function disableCmsUser(userId: string, currentAuthUserId: string): Promise<CmsUser> {
  if (userId === currentAuthUserId) {
    throw new Error('Cannot modify your own account')
  }

  const serviceClient = createServiceClient()

  // Get target user for last-super-admin check
  const { data: userData, error: getUserError } = await serviceClient.auth.admin.getUserById(userId)
  if (getUserError || !userData.user) {
    throw new Error('User not found')
  }

  // Last super admin guard (counts only active/unbanned SAs)
  if (userData.user.app_metadata?.role === 'super_admin') {
    if (await countActiveSuperAdmins(serviceClient) <= 1) {
      throw new LastSuperAdminError()
    }
  }

  const { data, error } = await serviceClient.auth.admin.updateUserById(userId, {
    ban_duration: '876000h',
  })

  if (error) {
    throw new Error(`Failed to disable user: ${error.message}`)
  }

  return transformAuthUser(data.user)
}

/**
 * Enable (unban) a CMS user and clear deleted_at metadata.
 * Handles both "Enable" (disabled user) and "Restore" (deleted user).
 *
 * @param userId - The user ID to enable/restore
 * @throws Error with "User not found" if userId doesn't exist
 */
export async function enableCmsUser(userId: string): Promise<CmsUser> {
  const serviceClient = createServiceClient()

  // Get existing user to preserve app_metadata (CRITICAL: must spread to keep role)
  const { data: userData, error: getUserError } = await serviceClient.auth.admin.getUserById(userId)
  if (getUserError || !userData.user) {
    throw new Error('User not found')
  }

  const { data, error } = await serviceClient.auth.admin.updateUserById(userId, {
    ban_duration: 'none',
    app_metadata: { ...userData.user.app_metadata, deleted_at: null },
  })

  if (error) {
    throw new Error(`Failed to enable user: ${error.message}`)
  }

  return transformAuthUser(data.user)
}

/**
 * Soft-delete a CMS user: ban + set app_metadata.deleted_at timestamp.
 * Can be undone within 30 days by calling enableCmsUser (restore).
 *
 * @param userId - The user ID to delete
 * @param currentAuthUserId - The ID of the authenticated admin (for self-action guard)
 * @returns { email } on success (used by toast)
 * @throws Error with "Cannot modify your own account" for self-action
 * @throws LastSuperAdminError if deleting the last super admin
 * @throws Error with "User not found" if userId doesn't exist
 */
export async function deleteCmsUser(
  userId: string,
  currentAuthUserId: string,
): Promise<{ email: string }> {
  if (userId === currentAuthUserId) {
    throw new Error('Cannot modify your own account')
  }

  const serviceClient = createServiceClient()

  // Get existing user for metadata merge + validation
  const { data: userData, error: getUserError } = await serviceClient.auth.admin.getUserById(userId)
  if (getUserError || !userData.user) {
    throw new Error('User not found')
  }

  // Last super admin guard (counts only active/unbanned SAs)
  if (userData.user.app_metadata?.role === 'super_admin') {
    if (await countActiveSuperAdmins(serviceClient) <= 1) {
      throw new LastSuperAdminError()
    }
  }

  const { error } = await serviceClient.auth.admin.updateUserById(userId, {
    ban_duration: '876000h',
    app_metadata: { ...userData.user.app_metadata, deleted_at: new Date().toISOString() },
  })

  if (error) {
    throw new Error(`Failed to delete user: ${error.message}`)
  }

  return { email: userData.user.email ?? '' }
}
