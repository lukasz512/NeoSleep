import type { Request } from "express";
import { getDb } from "../db/connection.js";
import { DEPLOY_ENV } from "../env.js";
import { tenantSlugFromHost } from "../db.js";
import type { RequestWithId } from "../middleware/requestId.js";
import { redactValue } from "./redact.js";

/** One row of platform.event (CORE-776): the envelope every module writes, payload already redacted. */
export interface EventInput {
  module: string;
  type: string;
  tenant_slug?: string | null;
  region?: string | null;
  actor_id?: string | null;
  actor_role?: string | null;
  session_id?: string | null;
  request_id?: string | null;
  target_type?: string | null;
  target_id?: string | null;
  status?: number | null;
  duration_ms?: number | null;
  payload?: Record<string, unknown>;
  app_version?: string | null;
}

export interface EventRow extends Required<Omit<EventInput, "payload">> {
  event_id: string;
  ts: string;
  env: string;
  payload: Record<string, unknown>;
}

/** Writes one event. Never throws: telemetry must not change what the user sees (CORE-776 AC5). */
export async function recordEvent(input: EventInput): Promise<void> {
  try {
    const db = getDb();
    if (!db) return;
    await db.query(
      `INSERT INTO platform.event
         (env, tenant_slug, region, actor_id, actor_role, session_id, request_id, module, type,
          target_type, target_id, status, duration_ms, payload, app_version)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15)`,
      [
        DEPLOY_ENV,
        input.tenant_slug ?? null,
        input.region ?? null,
        input.actor_id ?? null,
        input.actor_role ?? null,
        input.session_id ?? null,
        input.request_id ?? null,
        input.module,
        input.type,
        input.target_type ?? null,
        input.target_id ?? null,
        input.status ?? null,
        input.duration_ms ?? null,
        JSON.stringify(redactValue(input.payload ?? {})),
        input.app_version ?? process.env.APP_VERSION ?? null,
      ]
    );
  } catch (e) {
    console.error("recordEvent failed:", e instanceof Error ? e.message : e);
  }
}

/** The envelope fields every request-bound event shares. */
export function requestEnvelope(req: Request): Pick<EventInput, "tenant_slug" | "actor_id" | "actor_role" | "request_id" | "duration_ms"> {
  const r = req as RequestWithId;
  return {
    tenant_slug: tenantSlugFromHost(req.hostname),
    actor_id: req.user?.sub ?? null,
    actor_role: req.user?.role ?? null,
    request_id: r.requestId ?? null,
    duration_ms: r.startedAt ? Date.now() - r.startedAt : null,
  };
}

export async function listEventsByRequestId(requestId: string): Promise<EventRow[]> {
  const db = getDb();
  if (!db) return [];
  const { rows } = await db.query<EventRow>(
    "SELECT * FROM platform.event WHERE request_id = $1 ORDER BY ts ASC LIMIT 200",
    [requestId]
  );
  return rows;
}
