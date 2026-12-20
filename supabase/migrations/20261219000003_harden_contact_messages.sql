-- Migration: Harden contact_messages (landing redesign review)
--
-- 1. Admin access needs a finished MFA sign-in. The admin app already refuses
--    sessions below aal2 (requireApiAuth), but RLS only checked the role, so an
--    admin token that had passed only the password step could read visitor
--    names, emails and messages through PostgREST directly. Backup-code
--    sign-ins stay at aal1 and are already sent back to MFA by the app, so
--    no working admin path loses access.
-- 2. Request metadata is capped. The Server Action stores at most 64 chars of
--    IP and 512 of user agent; these checks are the backstop.
-- 3. anon gets no table privileges at all (it has no policy either), so the
--    grants say what the policies mean.

-- =============================================================================
-- 1. Policies: admin role AND aal2
-- =============================================================================

DROP POLICY IF EXISTS "Admins can read contact messages" ON contact_messages;
DROP POLICY IF EXISTS "Admins can update contact messages" ON contact_messages;

CREATE POLICY "Admins can read contact messages" ON contact_messages
  FOR SELECT
  TO authenticated
  USING (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('admin', 'super_admin')
    AND (select auth.jwt() ->> 'aal') = 'aal2'
  );

CREATE POLICY "Admins can update contact messages" ON contact_messages
  FOR UPDATE
  TO authenticated
  USING (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('admin', 'super_admin')
    AND (select auth.jwt() ->> 'aal') = 'aal2'
  )
  WITH CHECK (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('admin', 'super_admin')
    AND (select auth.jwt() ->> 'aal') = 'aal2'
  );

-- =============================================================================
-- 2. Length caps on request metadata
-- =============================================================================

-- Existing rows were written before the action capped these; trim them first
UPDATE contact_messages SET ip_address = left(ip_address, 64) WHERE char_length(ip_address) > 64;
UPDATE contact_messages SET user_agent = left(user_agent, 512) WHERE char_length(user_agent) > 512;

ALTER TABLE contact_messages
  ADD CONSTRAINT contact_messages_ip_address_length CHECK (ip_address IS NULL OR char_length(ip_address) <= 64),
  ADD CONSTRAINT contact_messages_user_agent_length CHECK (user_agent IS NULL OR char_length(user_agent) <= 512);

-- =============================================================================
-- 3. anon: no privileges
-- =============================================================================

REVOKE ALL ON contact_messages FROM anon;
