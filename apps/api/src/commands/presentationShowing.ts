import type { TenantContext } from "../context/TenantContext.js";
import { getPresentationById, insertAuditLog } from "../db.js";
import { NotFoundError, ValidationError } from "../errors.js";

/**
 * Presentation showings (CORE-440): one row each time a user presents a deck.
 * slide_views: [{ slide, duration_sec, rating }], rating 0-10 or null (never rated).
 */

export interface SlideView {
  slide: number;
  duration_sec: number;
  rating: number | null;
}

export interface PresentationShowing {
  id: string;
  presentation_id: string;
  user_id: string | null;
  encounter_id: string | null;
  started_at: string;
  ended_at: string;
  slide_views: SlideView[];
  total_duration_sec: number;
  average_rating: number | null;
}

interface ShowingRow {
  id: string;
  presentation_id: string;
  user_id: string | null;
  encounter_id: string | null;
  started_at: Date;
  ended_at: Date;
  slide_views: SlideView[];
}

const MAX_SLIDES = 500;

export function toShowing(row: ShowingRow): PresentationShowing {
  const rated = row.slide_views.filter((v) => v.rating !== null).map((v) => v.rating as number);
  return {
    id: row.id,
    presentation_id: row.presentation_id,
    user_id: row.user_id,
    encounter_id: row.encounter_id,
    started_at: row.started_at.toISOString(),
    ended_at: row.ended_at.toISOString(),
    slide_views: row.slide_views,
    total_duration_sec: row.slide_views.reduce((sum, v) => sum + v.duration_sec, 0),
    average_rating: rated.length === 0 ? null : Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10,
  };
}

export function normalizeSlideViews(input: unknown): SlideView[] {
  if (!Array.isArray(input)) throw new ValidationError("slide_views must be an array");
  if (input.length > MAX_SLIDES) throw new ValidationError(`slide_views has more than ${MAX_SLIDES} entries`);
  return input.map((raw, i) => {
    const v = (raw ?? {}) as Record<string, unknown>;
    const slide = v.slide;
    if (typeof slide !== "number" || !Number.isInteger(slide) || slide < 1) {
      throw new ValidationError(`slide_views[${i}].slide must be a whole number from 1`);
    }
    const duration = v.duration_sec;
    if (typeof duration !== "number" || !Number.isFinite(duration) || duration < 0) {
      throw new ValidationError(`slide_views[${i}].duration_sec must be 0 or more`);
    }
    const rating = v.rating ?? null;
    if (rating !== null && (typeof rating !== "number" || !Number.isInteger(rating) || rating < 0 || rating > 10)) {
      throw new ValidationError(`slide_views[${i}].rating must be a whole number from 0 to 10, or null`);
    }
    return { slide, duration_sec: Math.round(duration), rating };
  });
}

function parseDate(value: unknown, field: string): Date {
  const d = typeof value === "string" ? new Date(value) : new Date(NaN);
  if (Number.isNaN(d.getTime())) throw new ValidationError(`${field} must be an ISO date-time`);
  return d;
}

export interface RecordShowingInput {
  started_at?: unknown;
  ended_at?: unknown;
  slide_views?: unknown;
  encounter_id?: unknown;
}

export async function RecordPresentationShowingCommand(
  ctx: TenantContext,
  presentationId: string,
  input: RecordShowingInput
): Promise<PresentationShowing> {
  const startedAt = parseDate(input.started_at, "started_at");
  const endedAt = parseDate(input.ended_at, "ended_at");
  if (endedAt < startedAt) throw new ValidationError("ended_at must not be before started_at");
  const slideViews = normalizeSlideViews(input.slide_views);
  const encounterId = typeof input.encounter_id === "string" && input.encounter_id ? input.encounter_id : null;

  const presentation = await getPresentationById(ctx.client, presentationId);
  if (!presentation) throw new NotFoundError("Presentation not found");

  const { rows } = await ctx.client.query<ShowingRow>(
    `INSERT INTO presentation_showing (presentation_id, user_id, encounter_id, started_at, ended_at, slide_views)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING id, presentation_id, user_id, encounter_id, started_at, ended_at, slide_views`,
    [presentationId, ctx.user.id, encounterId, startedAt, endedAt, JSON.stringify(slideViews)]
  );
  const showing = toShowing(rows[0]);

  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "create",
    entity_type: "PresentationShowing",
    entity_id: showing.id,
    entity_after: { presentation_id: presentationId, slides: slideViews.length, total_duration_sec: showing.total_duration_sec },
    request_id: ctx.requestId,
  });

  return showing;
}

export async function GetPresentationShowingsQuery(ctx: TenantContext, presentationId: string): Promise<PresentationShowing[]> {
  const { rows } = await ctx.client.query<ShowingRow>(
    `SELECT id, presentation_id, user_id, encounter_id, started_at, ended_at, slide_views
       FROM presentation_showing WHERE presentation_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [presentationId]
  );
  return rows.map(toShowing);
}
