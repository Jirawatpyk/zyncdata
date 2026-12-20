-- Migration: Lock system URLs away from anonymous readers (landing redesign review)
--
-- PRECONDITION (check on the cloud project before relying on this lock): the
-- Auth setting "Allow new users to sign up" must be OFF (accounts are
-- invitation-only, epics FR1). This lock covers the anon role only. If public
-- sign-up were on, anyone holding the publishable key could create an account,
-- get an `authenticated` JWT and read `url` (step 2 below), and could even enrol
-- TOTP, reach aal2 and see the signed-in landing, which checks aal2 + a
-- verified TOTP factor, not a role. Local supabase/config.toml keeps sign-up on
-- for development; the cloud project must not.
--
-- PUSH ORDER: push this ONLY AFTER the application code from this branch is
-- deployed. Older code reads `systems` as anon with a column list that includes
-- `url` (the signed-out landing, /coming-soon); once this runs, PostgREST answers
-- those queries with "permission denied for table systems" and the public pages
-- fail. The code from this branch never names `url` as anon:
--   - signed-out reads select PUBLIC_SYSTEM_SELECT_COLUMNS (src/lib/systems/queries.ts),
--   - the signed-out landing learns system URLs (to hide pillar links that point
--     at a system) through the service role, server-side only.
--
-- What changes
-- 1. anon loses table-level SELECT on public.systems and gets SELECT on every
--    column except `url`. The RLS policy "Public can view enabled systems"
--    (enabled = true) is unchanged and still decides WHICH rows anon sees; this
--    decides WHICH columns. With it, the publishable key alone can no longer read
--    the `url` column of `systems` through PostgREST (select=url or select=* is
--    refused). This is not a promise that no system address is public:
--    landing_page_content stays readable by anon (content and draft_content,
--    policy "Public can view landing page content"), and a pillar link an admin
--    enters there (the seed's DxT Smart Platform pillar points at the SLS
--    sign-in page) can name a system's host. The landing hides such pillar
--    links from signed-out visitors, but the row itself is public data: do not
--    put an address in landing content that must stay private.
-- 2. authenticated keeps its table-level SELECT: signed-in users read `url` as
--    before (the landing only shows it to users whose sign-in finished MFA; RLS
--    and grants cannot see the app's aal rule, so an aal1 token can still read
--    `url` directly. That is unchanged by this migration).
-- 3. Realtime: `systems` is in the supabase_realtime publication
--    (20260212000001_enable_realtime_systems). Until now an anon subscriber to
--    postgres_changes on `systems` received full rows, `url` included, for every
--    enabled system. Realtime's realtime.apply_rls computes each column's
--    visibility with has_column_privilege(<subscriber role>, ..., 'SELECT') and
--    leaves out columns the role cannot select, so after this migration anon
--    events carry no `url`. The app's only subscriber (useHealthMonitor) is
--    mounted on /admin/analytics, runs as an admin (authenticated) and uses the
--    event only as a refetch signal. No publication change is needed.
--
-- Columns added to `systems` later are NOT readable by anon until granted here
-- (column grants do not cover new columns). Add each public column to the
-- GRANT below, to PUBLIC_SYSTEM_SELECT_COLUMNS, and to the guardrail test
-- (src/lib/systems/lock-system-urls-sql.test.ts).
--
-- Idempotent: REVOKE and GRANT can be re-run safely.

REVOKE SELECT ON public.systems FROM anon;

GRANT SELECT (
  id,
  name,
  logo_url,
  description,
  status,
  response_time,
  display_order,
  enabled,
  created_at,
  updated_at,
  deleted_at,
  last_checked_at,
  category,
  consecutive_failures,
  check_interval,
  timeout_threshold,
  failure_threshold
) ON public.systems TO anon;
