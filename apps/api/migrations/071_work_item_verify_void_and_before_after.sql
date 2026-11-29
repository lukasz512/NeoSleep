-- =============================================================================
-- Migration 071: verification that cannot mark a ticket by mistake (CORE-300, decision core300-r1)
--
-- docs/stories/board-verify-no-false-failures.md. Platform schema only, so
-- create_tenant_schema() is not regenerated.
--
--   work_item.verify_failures  failed runs in a row. The first one keeps the ticket in
--                              Verifying; the second one (a different run) marks it fail
--                              and creates the fix ticket (D4). A pass or a voided run resets it.
--   work_item.before_after     plain-text before/after of a change without a UI. With a ci
--                              link it lets a session hand over to Needs Review without an
--                              artifact link (D3).
--
-- ROLLBACK (manual): DROP COLUMN verify_failures, before_after.
-- =============================================================================

ALTER TABLE platform.work_item ADD COLUMN IF NOT EXISTS verify_failures INT NOT NULL DEFAULT 0;
ALTER TABLE platform.work_item ADD COLUMN IF NOT EXISTS before_after TEXT;
