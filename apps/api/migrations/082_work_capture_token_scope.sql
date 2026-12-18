-- =============================================================================
-- Migration 082: create-only token scope for the Apple Shortcut (CORE-589)
--
-- A phone token may only POST /api/v1/work-capture (a Backlog ticket + one image).
-- It lives in the session-token table with scope = 'capture'; session lookups
-- ignore it, so it cannot read, edit or comment on anything.
--
-- ROLLBACK (manual): DELETE FROM platform.work_session_token WHERE scope = 'capture';
--   ALTER TABLE platform.work_session_token DROP COLUMN scope;
-- =============================================================================

ALTER TABLE platform.work_session_token
  ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'session'
  CHECK (scope IN ('session', 'capture'));
