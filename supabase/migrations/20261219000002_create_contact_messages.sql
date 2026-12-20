-- Migration: Create contact_messages table for the landing page contact form
-- Landing redesign, Phase 2 (contact backend)
--
-- Messages are written only by the contact Server Action through the service
-- role client. Admins read them and change their status in the admin inbox.
-- Anonymous visitors have no access at all.
--
-- The length checks are a backstop for the Zod schema (src/lib/validations/contact.ts),
-- which enforces the exact limits. Minimums here are only "not empty", because
-- Zod counts UTF-16 units and char_length counts code points.

-- =============================================================================
-- contact_messages table
-- =============================================================================

CREATE TABLE contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  email TEXT NOT NULL CHECK (char_length(email) BETWEEN 1 AND 255),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 5000),
  source TEXT NOT NULL CHECK (source IN ('hero', 'closing')),
  ip_address TEXT,                  -- first entry of x-forwarded-for
  user_agent TEXT,                  -- browser user agent string
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- Indexes
-- =============================================================================

CREATE INDEX idx_contact_messages_created_at ON contact_messages(created_at DESC);

-- =============================================================================
-- updated_at trigger (shared function from the systems migration)
-- =============================================================================

CREATE TRIGGER update_contact_messages_updated_at
  BEFORE UPDATE ON contact_messages
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- Row Level Security
-- =============================================================================

ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;

-- Admins can read messages
CREATE POLICY "Admins can read contact messages" ON contact_messages
  FOR SELECT
  TO authenticated
  USING (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('admin', 'super_admin')
  );

-- Admins can update messages (status changes). The policy decides which ROWS
-- an admin may update; the column grant further down limits which COLUMNS.
CREATE POLICY "Admins can update contact messages" ON contact_messages
  FOR UPDATE
  TO authenticated
  USING (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('admin', 'super_admin')
  )
  WITH CHECK (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('admin', 'super_admin')
  );

-- Only the service role inserts (the contact Server Action). No anon policy:
-- visitors never touch this table directly. No DELETE policy.
CREATE POLICY "Service role can insert contact messages" ON contact_messages
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- =============================================================================
-- Column privileges
-- =============================================================================

-- RLS filters rows, not columns. Without this, an admin JWT calling PostgREST
-- directly could rewrite a visitor's name, email or message after the fact.
-- Signed-in users may change only `status`; the trigger above still sets
-- updated_at, because column privileges apply to the statement's SET list,
-- not to changes a BEFORE trigger makes. anon has no policy, so it is revoked
-- too, to keep the grants honest.
REVOKE UPDATE ON contact_messages FROM anon, authenticated;
GRANT UPDATE (status) ON contact_messages TO authenticated;
