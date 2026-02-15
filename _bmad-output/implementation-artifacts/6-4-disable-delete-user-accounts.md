# Story 6.4: Disable & Delete User Accounts

Status: done

## Story

As a Super Admin,
I want to disable or delete user accounts,
so that I can revoke access when team members leave or as needed.

## Acceptance Criteria (AC)

1. **Given** I am on the User Management page, **When** I click "Disable" on an active user, **Then** the user's account is banned via Supabase Auth (`ban_duration: '876000h'`), **And** the user immediately loses CMS access on next request, **And** the user record is preserved in the database, **And** I see a success toast: "User {email} has been disabled"
2. **Given** a user is disabled, **When** they attempt to log in, **Then** they see "Account disabled. Contact your administrator." (instead of generic login error)
3. **Given** I click "Delete" on a user, **When** a confirmation dialog appears ("Are you sure you want to delete {name}? This can be undone within 30 days.") and I confirm, **Then** the user is soft-deleted (banned + `app_metadata.deleted_at` timestamp set), **And** the user disappears from active view but shows with "Deleted" badge in admin list, **And** I see a success toast: "User {email} has been deleted"
4. **Given** a disabled user exists in the list, **When** I click "Enable", **Then** the user is unbanned (`ban_duration: 'none'`) and `deleted_at` is cleared, **And** the user regains CMS access, **And** I see a success toast: "User {email} has been enabled"
5. **Given** I try to disable or delete my own Super Admin account, **When** I attempt the action, **Then** the system prevents it with error: "Cannot modify your own account"
6. **Given** only one Super Admin exists, **When** I try to disable or delete that Super Admin, **Then** the system prevents it with error: "At least one Super Admin is required"
7. **Given** the auth guard (`requireAuth` / `requireApiAuth`) processes a request, **When** the authenticated user has `banned_until` set in the future, **Then** the request is rejected (redirect to login for pages, 403 for API routes) — even if JWT is still valid

## Tasks / Subtasks

<!-- P1 (Epic 4 Retro): SPLITTING THRESHOLD — 11 tasks, 3 architectural layers (data + API + UI). Within threshold. -->

- [x] Task 1: Extend CmsUser type + update transformAuthUser + update mock factories (AC: all)
  - [x] 1.1 In `src/lib/validations/user.ts`, add `isActive: boolean` and `deletedAt: string | null` to `CmsUser` interface
  - [x] 1.2 In `src/lib/users/queries.ts`, update `transformAuthUser()` to derive `isActive` from `!authUser.banned_until` (null = active, any value = banned) and `deletedAt` from `authUser.app_metadata?.deleted_at ?? null`
  - [x] 1.3 In `src/lib/test-utils/mock-factories.ts`, update `CMS_USER_DEFAULTS` to include `isActive: true` and `deletedAt: null`
  - [x] 1.4 Update existing tests that snapshot/assert CmsUser shape — add `isActive` and `deletedAt` to expected objects in these files:
    - `src/lib/users/queries.test.ts`
    - `src/lib/users/mutations.test.ts`
    - `src/app/api/users/route.test.ts`
    - `src/app/api/users/[userId]/route.test.ts`
    - `src/lib/admin/mutations/users.test.tsx`
    - `src/app/admin/users/_components/UsersTable.test.tsx`
  - [x] 1.5 Add unit tests for transform: banned user → `isActive: false`, deleted user → `deletedAt` populated

- [x] Task 2: Add disableCmsUser() + enableCmsUser() mutations (AC: 1, 4, 5, 6)
  - [x] 2.1 In `src/lib/users/mutations.ts`, add `disableCmsUser(userId: string, currentAuthUserId: string): Promise<CmsUser>`
  - [x] 2.2 Self-action guard: if `userId === currentAuthUserId` → throw `new Error('Cannot modify your own account')`
  - [x] 2.3 Last-super-admin guard: `getUserById` → check if target is `super_admin` → `listUsers()` → count super admins → if ≤ 1 → throw `LastSuperAdminError()`
  - [x] 2.4 Call `serviceClient.auth.admin.updateUserById(userId, { ban_duration: '876000h' })` — bans for ~100 years
  - [x] 2.5 Add `enableCmsUser(userId: string): Promise<CmsUser>` — call `updateUserById(userId, { ban_duration: 'none', app_metadata: { ...existing, deleted_at: null } })` — unban + clear deleted_at (handles both enable and restore)
  - [x] 2.6 **CRITICAL:** When updating `app_metadata`, MUST spread existing metadata first: `{ ...existingUser.app_metadata, deleted_at: null }` — otherwise you'll WIPE the `role` field. Get existing metadata via `getUserById` first.
  - [x] 2.7 Add tests to `src/lib/users/mutations.test.ts` — success, not found, self-action, last super admin (~8 tests)

- [x] Task 3: Add deleteCmsUser() mutation (AC: 3, 5, 6)
  - [x] 3.1 In `src/lib/users/mutations.ts`, add `deleteCmsUser(userId: string, currentAuthUserId: string): Promise<{ email: string }>`
  - [x] 3.2 Self-action guard: same as disable
  - [x] 3.3 Last-super-admin guard: same as disable
  - [x] 3.4 Get existing user via `getUserById` to preserve `app_metadata`
  - [x] 3.5 Call `updateUserById(userId, { ban_duration: '876000h', app_metadata: { ...existing.app_metadata, deleted_at: new Date().toISOString() } })` — ban + mark deleted
  - [x] 3.6 Return `{ email }` (used by success toast)
  - [x] 3.7 Add tests to `src/lib/users/mutations.test.ts` (~5 tests)

- [x] Task 4: Create API routes for disable, enable, delete (AC: 1, 3, 4, 5, 6)
  - [x] 4.1 Create `src/app/api/users/[userId]/disable/route.ts` — POST handler
  - [x] 4.2 Guard: `requireApiAuth('super_admin')` + `isAuthError` check
  - [x] 4.3 Await async params: `const { userId } = await params` (Next.js 16)
  - [x] 4.4 Pass `auth.user.id` as `currentAuthUserId` to mutation for self-action check
  - [x] 4.5 Catch `LastSuperAdminError` → 409 CONFLICT; self-action error → 409 CONFLICT; generic → 500
  - [x] 4.6 Create `src/app/api/users/[userId]/enable/route.ts` — POST handler (same pattern)
  - [x] 4.7 Add `DELETE` handler to existing `src/app/api/users/[userId]/route.ts`
  - [x] 4.8 Create test files for each route: `disable/route.test.ts`, `enable/route.test.ts`, update `route.test.ts` (~12-15 tests total)

- [x] Task 5: Add React Query hooks (AC: 1, 3, 4)
  - [x] 5.1 In `src/lib/admin/mutations/users.ts`, add `useDisableUser()` hook
  - [x] 5.2 `mutationFn`: POST to `/api/users/${userId}/disable`, unwrap response
  - [x] 5.3 Optimistic update: set `isActive: false` in cached user list
  - [x] 5.4 Add `useEnableUser()` hook — POST to `/api/users/${userId}/enable`, optimistic: set `isActive: true, deletedAt: null`
  - [x] 5.5 Add `useDeleteUser()` hook — DELETE to `/api/users/${userId}`, optimistic: set `isActive: false, deletedAt: timestamp`
  - [x] 5.6 All hooks: `onError` rollback, `onSettled` invalidate `['admin', 'users']`
  - [x] 5.7 Add tests to `src/lib/admin/mutations/users.test.tsx` (~6 tests)

- [x] Task 6: Create DisableUserDialog component (AC: 1, 5, 6)
  - [x] 6.1 Create `src/app/admin/users/_components/DisableUserDialog.tsx`
  - [x] 6.2 Use `AlertDialog` (destructive confirmation pattern, like ResetPasswordDialog)
  - [x] 6.3 Body: "**{email}** will immediately lose CMS access. You can re-enable the account later."
  - [x] 6.4 `AlertDialogAction` with `e.preventDefault()` for async confirm (known gotcha: auto-closes otherwise)
  - [x] 6.5 Success toast: "User {email} has been disabled"
  - [x] 6.6 Error toast for failures (self-action → inline error like EditRoleDialog for last-super-admin; generic → toast)
  - [x] 6.7 Loading state: spinner + disabled buttons during mutation
  - [x] 6.8 Create `src/app/admin/users/_components/DisableUserDialog.test.tsx` (~5 tests)

- [x] Task 7: Create DeleteUserDialog component (AC: 3, 5, 6)
  - [x] 7.1 Create `src/app/admin/users/_components/DeleteUserDialog.tsx`
  - [x] 7.2 Use `AlertDialog` with destructive styling
  - [x] 7.3 Body: "Are you sure you want to delete **{email}**? This can be undone within 30 days."
  - [x] 7.4 `AlertDialogAction` with `e.preventDefault()` for async confirm
  - [x] 7.5 Success toast: "User {email} has been deleted"
  - [x] 7.6 Error handling: same pattern as DisableUserDialog
  - [x] 7.7 Create `src/app/admin/users/_components/DeleteUserDialog.test.tsx` (~5 tests)

- [x] Task 8: Update UsersTable with actions + status badges (AC: 1, 3, 4)
  - [x] 8.1 Replace `{/* Story 6-4 actions */}` placeholder (line 169) with conditional action items
  - [x] 8.2 **Active users** (`isActive && !deletedAt`): show "Disable" (`Ban` icon) + "Delete" (`Trash2` icon) in dropdown
  - [x] 8.3 **Disabled users** (`!isActive && !deletedAt`): show "Enable" (`ShieldCheck` icon) in dropdown
  - [x] 8.4 **Deleted users** (`!isActive && deletedAt`): show "Restore" (`RotateCcw` icon) in dropdown — calls enable endpoint (same operation as Enable; see O1 note below)
  - [x] 8.5 Add status badge column: "Active" (green), "Disabled" (amber), "Deleted" (red). Badge component has no amber variant — use `<Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200">Disabled</Badge>` for inline override. Use `destructive` variant for "Deleted".
  - [x] 8.X Rework existing `getStatusInfo(isConfirmed: boolean)` helper (lines 55-60) to accept full `CmsUser` and return `{ label, variant, className? }` covering all states: Active → green `default`, Disabled → amber `secondary` + className override, Deleted → red `destructive`, Invited → grey `outline` (for `!isConfirmed && isActive`)
  - [x] 8.6 Add `disablingUser`, `deletingUser` state (same pattern as `resettingUser`, `editingUser`)
  - [x] 8.7 Wire DisableUserDialog + DeleteUserDialog with controlled open/onOpenChange
  - [x] 8.8 For Enable/Restore: use `useEnableUser()` directly with toast (no dialog needed — instant action with toast feedback)
  - [x] 8.9 Update `src/app/admin/users/_components/UsersTable.test.tsx` (~5 tests)

- [x] Task 9: Update auth guard for banned users (AC: 7)
  - [x] 9.1 In `src/lib/auth/guard.ts`, after `getUser()` succeeds in `requireAuth()`, add: `if (user.banned_until && new Date(user.banned_until) > new Date()) { redirect('/auth/login?error=account_disabled') }`
  - [x] 9.2 Same check in `requireApiAuth()`: return 403 JSON `{ message: 'Account disabled', code: ErrorCode.FORBIDDEN }`
  - [x] 9.3 Update tests in `src/lib/auth/guard.test.ts` — add banned user test cases (~3 tests)

- [x] Task 10: Update login form for banned user error (AC: 2)
  - [x] 10.1 In `src/lib/actions/auth.ts` `loginAction()`, detect Supabase "banned" error in catch block
  - [x] 10.2 Check: `if (err instanceof Error && err.message.toLowerCase().includes('banned'))` → return `{ error: 'Account disabled. Contact your administrator.', rateLimited: false }`
  - [x] 10.3 In `src/app/auth/login/_components/LoginForm.tsx`, add `useSearchParams()` from `next/navigation` to read `?error=account_disabled` URL param on mount. Map `account_disabled` → "Account disabled. Contact your administrator." and display as form error. Note: `useSearchParams` requires a `<Suspense>` boundary — verify the login page already has one, or add it.
  - [x] 10.4 Update tests in `src/lib/actions/auth.test.ts` and `LoginForm.test.tsx` (~3 tests)

- [x] Task 11: Verify integration contracts
  - [x] 11.1 Verify `banned_until` field exists on Supabase Auth user object returned by `getUser()` and `getUserById()`
  - [x] 11.2 Verify `app_metadata` merge preserves `role` field when adding/clearing `deleted_at`
  - [x] 11.3 Verify banned users cannot sign in (Supabase returns error with "banned" in message)
  - [x] 11.4 Verify `ban_duration: 'none'` clears `banned_until` (unban works)
  - [x] 11.5 Run full test suite: `npm run test`
  - [x] 11.6 Run bundle budget: `npm run size`
  - [x] 11.7 Run type check: `npm run type-check`
  - [x] 11.8 Run lint: `npm run lint`

## Dev Notes

### Disable/Enable Architecture — Supabase Auth Ban

**Disable = Ban user via Supabase Auth Admin API:**
```typescript
await serviceClient.auth.admin.updateUserById(userId, { ban_duration: '876000h' })
// Sets banned_until ~100 years in the future
// Supabase natively blocks signInWithPassword for banned users
// Returns error containing "banned" in message
```

**Enable = Unban + clear deleted_at:**
```typescript
const { data: { user } } = await serviceClient.auth.admin.getUserById(userId)
await serviceClient.auth.admin.updateUserById(userId, {
  ban_duration: 'none', // Clears banned_until
  app_metadata: { ...user.app_metadata, deleted_at: null }, // Preserve role!
})
```

**Why `ban_duration` (not custom metadata flag):**
- Supabase Auth natively blocks login for banned users — no custom login-flow check needed
- `banned_until` is a first-class Auth field — reliable and immediate
- `ban_duration: 'none'` is the official unban mechanism
- Existing sessions with valid JWTs still work until expiry (1 hour per `jwt_expiry = 3600` in config.toml) — auth guard handles this gap

### Soft-Delete Architecture

**Delete = Ban + set `app_metadata.deleted_at`:**
```typescript
const { data: { user } } = await serviceClient.auth.admin.getUserById(userId)
await serviceClient.auth.admin.updateUserById(userId, {
  ban_duration: '876000h',
  app_metadata: { ...user.app_metadata, deleted_at: new Date().toISOString() },
})
```

**Status derivation in `transformAuthUser`:**
| `banned_until` | `app_metadata.deleted_at` | UI Status | Available Actions |
|---|---|---|---|
| null | null | Active (green) | Disable, Delete |
| future date | null | Disabled (amber) | Enable |
| future date | timestamp | Deleted (red) | Restore |

**30-day permanent cleanup:** Deferred to Epic 7 (D3 action item carried from Epic 3→4→5→6). For now, soft-deleted users remain in Supabase Auth indefinitely with `deleted_at` metadata. Audit log anonymization (`user_id` → `'deleted-user-[uuid]'`) is also Epic 7 scope (Story 7.5).

### CRITICAL: app_metadata Merge Gotcha

When updating `app_metadata`, you MUST spread existing metadata first:
```typescript
// CORRECT — preserves role
app_metadata: { ...existingUser.app_metadata, deleted_at: timestamp }

// WRONG — WIPES role field!
app_metadata: { deleted_at: timestamp }
```
Always call `getUserById()` first to get current `app_metadata`, then merge.

### Auth Guard Update — Banned User Session Gap

After banning a user, their existing JWT (up to 1 hour) remains valid. Supabase's `getUser()` still returns the user object with `banned_until` set. We must check this field in both auth guards:

```typescript
// In requireAuth() — redirect
if (user.banned_until && new Date(user.banned_until) > new Date()) {
  redirect('/auth/login?error=account_disabled')
}

// In requireApiAuth() — JSON error
if (user.banned_until && new Date(user.banned_until) > new Date()) {
  return NextResponse.json(
    { data: null, error: { message: 'Account disabled', code: ErrorCode.FORBIDDEN } },
    { status: 403 },
  )
}
```

**Place this check AFTER `getUser()` succeeds but BEFORE MFA and role checks.**

### Login Error Detection

Supabase Auth returns error with message containing "banned" when a banned user attempts `signInWithPassword`. The `loginAction` in `src/lib/actions/auth.ts` currently catches all errors and returns generic "Invalid email or password". For banned users, we need a specific message:

```typescript
catch (err) {
  if (isRedirectError(err)) throw err
  // Detect banned user — Supabase returns "User is banned" or similar
  if (err instanceof Error && err.message.toLowerCase().includes('banned')) {
    return { error: 'Account disabled. Contact your administrator.', rateLimited: false }
  }
  return { error: 'Invalid email or password', rateLimited: false }
}
```

**Security note:** This intentionally reveals that the account exists and is disabled. This is acceptable for enterprise admin platforms where account status is not a secret (the admin who disabled it already knows).

### Supabase APIs Used

| Method | Client | Purpose |
|--------|--------|---------|
| `auth.admin.updateUserById(userId, { ban_duration })` | Service | Ban/unban user |
| `auth.admin.updateUserById(userId, { app_metadata })` | Service | Set/clear deleted_at metadata |
| `auth.admin.getUserById(userId)` | Service | Get current user data (for metadata merge + validation) |
| `auth.admin.listUsers()` | Service | Count super admins (last-super-admin check) |
| `auth.getUser()` | SSR Server | Validate JWT + check banned_until in auth guard |

### Existing Patterns to Follow

**Domain mutation** (`src/lib/users/mutations.ts`):
- `import 'server-only'` guard
- `createServiceClient()` from `@/lib/supabase/service`
- `transformAuthUser()` from `@/lib/users/queries` for return value
- `LastSuperAdminError` class for 409 responses (reuse existing)
- Self-action: throw plain `Error('Cannot modify your own account')` — route handler catches and returns 409

**API route** (`src/app/api/users/[userId]/reset-password/route.ts`):
- `requireApiAuth('super_admin')` + `isAuthError` guard
- `const { userId } = await params` (Next.js 16 async params)
- `NextResponse.json({ data, error })` wrapper
- Error mapping: `LastSuperAdminError` → 409 CONFLICT, "Cannot modify" → 409, "not found" → 404, generic → 500
- Import `ErrorCode` from `@/lib/errors/codes`

**React Query hook** (`src/lib/admin/mutations/users.ts`):
- `useMutation<TData, TError, TVariables, TContext>` with proper generics
- `unwrapResponse<T>(res)` from `@/lib/admin/queries/api-adapter`
- Optimistic updates: `queryClient.setQueryData<CmsUser[]>(['admin', 'users'], ...)` with snapshot + rollback
- All hooks: `onSettled → invalidateQueries({ queryKey: ['admin', 'users'] })`

**AlertDialog confirmation** (`ResetPasswordDialog.tsx`):
- `AlertDialog` from shadcn/ui for destructive actions
- `e.preventDefault()` on `AlertDialogAction` for async confirm (known gotcha — auto-closes otherwise)
- Success/error toasts via `sonner`
- Loading state: `isPending` from `useMutation` → spinner + disabled buttons

**UsersTable dropdown** (`UsersTable.tsx`):
- Placeholder at line 169: `{/* Story 6-4 actions */}`
- Follow `resettingUser` / `editingUser` state pattern: add `disablingUser`, `deletingUser` with `useState<CmsUser | null>(null)`
- `DropdownMenuItem` with `onSelect` handler
- Actions hidden when `user.id === currentAuthUserId` (line 142)

### Protection Checks

1. **Self-action:** `userId === currentAuthUserId` → 409 "Cannot modify your own account"
   - Applied to: disable, delete
   - NOT applied to: enable/restore (admin wouldn't be banning themselves then restoring)

2. **Last super admin:** count `super_admin` role users → if only 1 and target is that user → 409 "At least one Super Admin is required"
   - Applied to: disable, delete
   - Reuse `LastSuperAdminError` class from `mutations.ts`
   - Same pattern as `updateCmsUserRole()` (Story 6-2)

3. **Already-deleted users:** Allow disable → delete (re-deleting doesn't hurt), but don't show redundant actions in UI

### UI Behavior Summary

| User Status | Badge | Dropdown Actions | Notes |
|-------------|-------|-----------------|-------|
| Active (`isActive && !deletedAt`) | Green "Active" | Disable, Delete | Also shows Change Role, Reset Password |
| Disabled (`!isActive && !deletedAt`) | Amber "Disabled" | Enable | Change Role hidden (can't change role of banned user) |
| Deleted (`!isActive && deletedAt`) | Red "Deleted" | Restore | Change Role + Reset Password hidden |

**Enable/Restore:** Direct action (no dialog) — click → API call → toast. These are non-destructive "undo" actions that don't need confirmation.

**O1 — Enable ≡ Restore:** Both operations call the same endpoint (`POST /api/users/[userId]/enable`) and the same server mutation (`enableCmsUser`). The server always does: unban + clear `deleted_at`. The only difference is the UI label ("Enable" for disabled users, "Restore" for deleted users) and the `useEnableUser()` hook handles both.

### Important Constraints

1. **NO database migration needed** — all state stored in Supabase Auth (ban_duration + app_metadata)
2. **Service client REQUIRED** (`src/lib/supabase/service.ts`) — admin operations bypass RLS
3. **`banned_until` field** — exists on Supabase Auth user object; null = not banned, date = banned until
4. **JWT expiry gap** — banned users with valid JWTs can still access for up to 1 hour. Auth guard check mitigates this.
5. **30-day cleanup deferred** — no cron job for permanent deletion (Epic 7 D3)
6. **Audit log anonymization deferred** — Epic 7 Story 7.5 scope
7. **AlertDialogAction** auto-closes on click — MUST use `e.preventDefault()` for async confirm
8. **NEVER use `await import()` in test files** — use static imports (MEMORY.md testing lesson)

### Security Considerations

1. **Service role key:** Used only server-side in `mutations.ts` — never exposed to client
2. **RBAC enforcement:** All endpoints guarded with `requireApiAuth('super_admin')`
3. **Self-action prevention:** Server-side check prevents admin from disabling/deleting themselves
4. **Last-super-admin protection:** Server-side count prevents system lockout
5. **Banned user error disclosure:** Intentionally reveals disabled status (enterprise context, not credential enumeration risk)
6. **JWT session gap:** Auth guard check ensures banned users are rejected even with valid JWTs

### Project Structure Notes

**New files (10):**
```
src/app/api/users/[userId]/disable/route.ts          # Disable endpoint
src/app/api/users/[userId]/disable/route.test.ts      # Disable tests
src/app/api/users/[userId]/enable/route.ts            # Enable/restore endpoint
src/app/api/users/[userId]/enable/route.test.ts       # Enable tests
src/app/admin/users/_components/DisableUserDialog.tsx  # Disable confirmation
src/app/admin/users/_components/DisableUserDialog.test.tsx
src/app/admin/users/_components/DeleteUserDialog.tsx   # Delete confirmation
src/app/admin/users/_components/DeleteUserDialog.test.tsx
```

**Modified files (12):**
```
src/lib/validations/user.ts                            # Add isActive, deletedAt to CmsUser
src/lib/users/queries.ts                               # Update transformAuthUser
src/lib/users/mutations.ts                             # Add disable/enable/delete mutations
src/lib/users/mutations.test.ts                        # Add mutation tests
src/lib/test-utils/mock-factories.ts                   # Update CMS_USER_DEFAULTS
src/lib/admin/mutations/users.ts                       # Add hooks
src/lib/admin/mutations/users.test.tsx                 # Add hook tests
src/app/api/users/[userId]/route.ts                    # Add DELETE handler
src/app/api/users/[userId]/route.test.ts               # Add DELETE tests
src/app/admin/users/_components/UsersTable.tsx          # Actions + badges
src/app/admin/users/_components/UsersTable.test.tsx     # Updated tests
src/lib/auth/guard.ts                                  # Banned user check
```

**Modified files (login flow — AC: 2):**
```
src/lib/actions/auth.ts                                # Banned error detection
src/app/auth/login/_components/LoginForm.tsx            # URL param error display
```

**Unchanged (reused as-is):**
```
src/lib/supabase/service.ts              # Service client factory
src/lib/supabase/proxy.ts                # No changes needed (auth guard handles ban check)
src/lib/errors/codes.ts                  # ErrorCode.FORBIDDEN, CONFLICT already exist
src/app/admin/users/_components/EditRoleDialog.tsx    # Unchanged
src/app/admin/users/_components/ResetPasswordDialog.tsx # Unchanged
```

### References

- [Source: _bmad-output/planning-artifacts/epics.md#Epic 6, Story 6.4 — FR10, FR14]
- [Source: _bmad-output/planning-artifacts/architecture.md#Authentication & Security]
- [Source: _bmad-output/project-context.md#Critical Implementation Rules]
- [Source: _bmad-output/implementation-artifacts/react-query-patterns.md#Rule 7 — mutateAsync + try/catch]
- [Source: _bmad-output/implementation-artifacts/security-pre-review-checklist.md]
- [Source: src/lib/users/mutations.ts — existing mutations + LastSuperAdminError pattern]
- [Source: src/lib/users/queries.ts — transformAuthUser pattern]
- [Source: src/lib/auth/guard.ts — requireAuth + requireApiAuth patterns]
- [Source: src/lib/actions/auth.ts — loginAction error handling]
- [Source: src/app/admin/users/_components/UsersTable.tsx:169 — Story 6-4 placeholder]
- [Source: src/app/admin/users/_components/ResetPasswordDialog.tsx — AlertDialog + e.preventDefault() pattern]
- [Source: src/lib/admin/mutations/users.ts — React Query hook patterns with optimistic updates]
- [Source: Supabase Docs: auth.admin.updateUserById — ban_duration for disable/enable]
- [Source: Supabase Docs: auth.admin.deleteUser — soft delete option (NOT used, we use ban + metadata)]

## Implementation Metrics

- **New files:** 8 (4 components + 4 test files)
- **Modified files:** 20 (12 source + 8 test files)
- **New API routes:** 2 (disable, enable) + 1 DELETE handler added
- **New React Query hooks:** 3 (useDisableUser, useEnableUser, useDeleteUser)
- **New UI components:** 2 (DisableUserDialog, DeleteUserDialog)
- **Test suites:** 151 files, 1737 tests (baseline: 144 files, 1634 tests → +7 files, +103 tests)
- **Type check:** Pass
- **Lint:** Pass
- **Bundle budget:** All routes within budget
- [Source: GitHub Discussion #9239 — Supabase disable/deactivate user approaches]

## Scope Additions

<!-- P4 (Epic 3 Retro): Document unplanned changes in real-time as they happen -->

| Change | Reason | Impact |
|--------|--------|--------|
| Extracted `countActiveSuperAdmins()` helper | CR fix H1: guard counted banned SAs → system lockout risk | `mutations.ts` — 3 call sites consolidated |
| Added `<Suspense fallback={null}>` | CR fix L2: `useSearchParams` needs Suspense boundary | `login/page.tsx` — no functional change |
| Added 3 new test cases | CR fixes M2 + H1: expired ban API test + banned-SA edge cases | `guard.test.ts`, `mutations.test.ts` |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

(none)

### Completion Notes List

- All 11 tasks implemented and tested
- 3 new mutations: `disableCmsUser`, `enableCmsUser`, `deleteCmsUser`
- Auth guard updated for banned user session gap
- Login flow detects banned user and shows specific error
- Code review fix: extracted `countActiveSuperAdmins()` helper to exclude banned SAs from guard count

### File List

<!-- P2 (Epic 3 Retro): Verify File List matches all new/modified/deleted files. Post-commit: run `npm run story-metrics` to cross-check. -->

**New files (8):**
- `src/app/api/users/[userId]/disable/route.ts`
- `src/app/api/users/[userId]/disable/route.test.ts`
- `src/app/api/users/[userId]/enable/route.ts`
- `src/app/api/users/[userId]/enable/route.test.ts`
- `src/app/admin/users/_components/DisableUserDialog.tsx`
- `src/app/admin/users/_components/DisableUserDialog.test.tsx`
- `src/app/admin/users/_components/DeleteUserDialog.tsx`
- `src/app/admin/users/_components/DeleteUserDialog.test.tsx`

**Modified files (16 source + 9 test):**
- `src/lib/validations/user.ts` — added `isActive`, `deletedAt` to `CmsUser`
- `src/lib/users/queries.ts` — updated `transformAuthUser`
- `src/lib/users/queries.test.ts` — added transform tests for banned/deleted
- `src/lib/users/mutations.ts` — added disable/enable/delete + `countActiveSuperAdmins` helper
- `src/lib/users/mutations.test.ts` — added mutation tests incl. banned-SA edge case
- `src/lib/test-utils/mock-factories.ts` — updated `CMS_USER_DEFAULTS`
- `src/lib/admin/mutations/users.ts` — added hooks: `useDisableUser`, `useEnableUser`, `useDeleteUser`
- `src/lib/admin/mutations/users.test.tsx` — added hook tests
- `src/app/api/users/[userId]/route.ts` — added DELETE handler
- `src/app/api/users/[userId]/route.test.ts` — added DELETE tests
- `src/app/api/users/route.test.ts` — updated CmsUser shape assertions
- `src/app/admin/users/_components/UsersTable.tsx` — actions + status badges
- `src/app/admin/users/_components/UsersTable.test.tsx` — badge + action tests
- `src/lib/auth/guard.ts` — banned user check in both guards
- `src/lib/auth/guard.test.ts` — banned/expired ban tests for both guards
- `src/lib/actions/auth.ts` — banned error detection in loginAction
- `src/lib/actions/auth.test.ts` — banned login test
- `src/app/auth/login/_components/LoginForm.tsx` — URL param error display
- `src/app/auth/login/_components/LoginForm.test.tsx` — URL error tests
- `src/app/auth/login/page.tsx` — added `<Suspense fallback={null}>` wrapper

### Code Review

- **Reviewer:** Claude Opus 4.6 (AI)
- **Date:** 2026-02-15
- **Result:** Approved (with fixes applied)
- **Issues found:** 7 (1 HIGH, 2 MEDIUM, 4 LOW)
- **Issues fixed:** 5 (H1, M1, M2, L2, L4)
- **Issues accepted:** 2 (L1 login/page.tsx undocumented — now documented; L3 AC `{name}` vs `{email}` — no name field exists, acceptable)
- **Key fix:** `countActiveSuperAdmins()` helper excludes banned SAs from last-super-admin guard, preventing lockout edge case
