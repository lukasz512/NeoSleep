-- =============================================================================
-- Migration 072: acceptance criteria → tests → status on the ticket (CORE-329)
--
-- docs/stories/board-ac-map-tests-on-ticket.md. Platform schema only, so
-- create_tenant_schema() is not regenerated.
--
--   work_item.ac_map  JSONB, nullable. Shape: [{ "ac": text, "tests": [{ "name", "file", "status" }] }]
--                     status is pass | fail | skipped | unknown. Written when a ticket moves to
--                     Needs Review and updated per test by the verification run. Older shapes
--                     (quality-gate testCoverageMap, verify_results) are normalized on read.
--
-- ROLLBACK (manual): DROP COLUMN ac_map.
-- =============================================================================

ALTER TABLE platform.work_item ADD COLUMN IF NOT EXISTS ac_map JSONB;
