-- =============================================================================
-- 085_event.sql — CORE-776: platform.event, the append-only telemetry table.
-- Story: docs/stories/core-776-event-table.md. Platform schema only, so
-- create_tenant_schema() is not regenerated.
-- One row per event, never deduplicated (platform.diagnostics dedups and
-- overwrites request_id/user_id). payload is already redacted by the writer.
--
-- ROLLBACK (manual): DROP TABLE platform.event;
-- =============================================================================

CREATE TABLE IF NOT EXISTS platform.event (
  event_id     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  ts           TIMESTAMPTZ NOT NULL DEFAULT now(),
  env          TEXT        NOT NULL,
  tenant_slug  TEXT,
  region       TEXT,
  actor_id     TEXT,
  actor_role   TEXT,
  session_id   TEXT,
  request_id   TEXT,
  module       TEXT        NOT NULL,
  type         TEXT        NOT NULL,
  target_type  TEXT,
  target_id    TEXT,
  status       INTEGER,
  duration_ms  INTEGER,
  payload      JSONB       NOT NULL DEFAULT '{}'::jsonb,
  app_version  TEXT
);

CREATE INDEX IF NOT EXISTS event_tenant_ts_idx ON platform.event (tenant_slug, ts DESC);
CREATE INDEX IF NOT EXISTS event_request_idx   ON platform.event (request_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS event_type_ts_idx   ON platform.event (type, ts DESC);

-- Append-only: a trigger refuses UPDATE and DELETE for every role (ADR-010 pattern).
CREATE OR REPLACE FUNCTION platform.event_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'platform.event is append-only' USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS event_no_update ON platform.event;
CREATE TRIGGER event_no_update BEFORE UPDATE OR DELETE ON platform.event
  FOR EACH ROW EXECUTE FUNCTION platform.event_append_only();
