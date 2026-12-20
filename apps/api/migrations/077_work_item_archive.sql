-- =============================================================================
-- Migration 074: archive old closed board tickets (CORE-195)
--
-- docs/stories/CORE-195-board-pagination-filters.md. Platform schema only, so
-- create_tenant_schema() is not regenerated.
--
--   work_item.archived_at  TIMESTAMPTZ, nullable. Set = hidden from board lists and counts;
--                          the row, its events and GET by key stay. Nothing is deleted.
--
-- The backfill archives done/canceled tickets whose last status change is over 30 days old.
-- POST /platform/work/archive { days } repeats it later.
--
-- ROLLBACK (manual): DROP INDEX platform.work_item_open_idx; ALTER TABLE platform.work_item DROP COLUMN archived_at;
-- =============================================================================

ALTER TABLE platform.work_item ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS work_item_open_idx
  ON platform.work_item (status, status_changed_at DESC, id DESC)
  WHERE archived_at IS NULL;

UPDATE platform.work_item
   SET archived_at = now()
 WHERE archived_at IS NULL
   AND status IN ('done', 'canceled')
   AND status_changed_at < now() - interval '30 days';
