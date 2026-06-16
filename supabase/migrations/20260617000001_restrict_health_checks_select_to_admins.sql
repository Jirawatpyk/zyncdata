-- Migration: Restrict health_checks SELECT (authenticated) to admins only
--
-- Security fix: the original policy from 20260209000001 used `USING (true)`,
-- which granted SELECT to EVERY authenticated user (including low-privilege
-- `user`-role accounts), not just admins. A normal user could query
-- `health_checks` directly via the Supabase client and read the full health
-- history of ALL systems — including disabled / soft-deleted / internal
-- systems and `error_message` text that may leak internal hostnames/IPs.
--
-- The Next.js API route already gates `requireApiAuth('admin')`, but RLS is the
-- last line of defense and must enforce the same boundary. Anonymous visitors
-- keep public history via the separate `anon` policy (enabled, non-deleted
-- systems only); non-admin authenticated users do not query this table.

DROP POLICY IF EXISTS "Admins can read all health checks" ON health_checks;

CREATE POLICY "Admins can read all health checks"
  ON health_checks FOR SELECT TO authenticated
  USING (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('admin', 'super_admin')
  );
