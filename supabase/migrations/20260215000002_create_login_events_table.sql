-- Migration: Create login_events table for user login history tracking
-- Story: 6.5 - User Login History & Activity Tracking
-- AC: #2, #3

-- =============================================================================
-- login_events table
-- =============================================================================

CREATE TABLE login_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,                     -- nullable: failed logins may not have valid user
  email TEXT NOT NULL,              -- always stored for both success and failure
  event_type TEXT NOT NULL CHECK (event_type IN ('login_success', 'login_failure', 'mfa_failure', 'logout')),
  ip_address TEXT,                  -- from x-forwarded-for header
  user_agent TEXT,                  -- browser user agent string
  metadata JSONB DEFAULT '{}',     -- extensible: { reason, mfa_method, etc. }
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =============================================================================
-- Indexes
-- =============================================================================

CREATE INDEX idx_login_events_user_id ON login_events(user_id, created_at DESC);
CREATE INDEX idx_login_events_created_at ON login_events(created_at DESC);

-- =============================================================================
-- Row Level Security
-- =============================================================================

ALTER TABLE login_events ENABLE ROW LEVEL SECURITY;

-- Super admins can read login events (no INSERT policy: service role bypasses RLS)
CREATE POLICY "Super admins can read login events" ON login_events
  FOR SELECT
  TO authenticated
  USING (
    (select (auth.jwt() -> 'app_metadata' ->> 'role')) IN ('super_admin')
  );
