import type { TenantContext } from "../context/TenantContext.js";
import { getPresentationById, insertAuditLog, insertPresentation, updatePresentation, type Presentation } from "../db.js";
import { NotFoundError, ValidationError } from "../errors.js";

/**
 * HTML deck source (CORE-519): the deck body lives in presentation_deck, the presentation's
 * file_url points at the route that serves it. Sanitizing happens when a deck is parsed for
 * showing (apps/pwa htmlDeck.ts), so a stored deck is never trusted as markup by the viewer.
 */

export const MAX_DECK_BYTES = 8 * 1024 * 1024;

export function deckUrl(presentationId: string): string {
  return `/api/v1/presentation/${presentationId}/deck.html`;
}

function validateHtml(html: unknown): string {
  if (typeof html !== "string" || !html.trim()) throw new ValidationError("html is required");
  if (Buffer.byteLength(html, "utf8") > MAX_DECK_BYTES) throw new ValidationError("Deck is larger than 8 MB");
  if (!/<section[\s>]/i.test(html)) throw new ValidationError("A deck needs at least one <section> slide");
  return html;
}

async function upsertDeck(ctx: TenantContext, presentationId: string, html: string): Promise<void> {
  await ctx.client.query(
    `INSERT INTO presentation_deck (presentation_id, html, updated_by, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (presentation_id) DO UPDATE SET html = EXCLUDED.html, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [presentationId, html, ctx.user.id]
  );
}

export async function CreatePresentationDeckCommand(
  ctx: TenantContext,
  input: { title?: unknown; html?: unknown; locale?: unknown }
): Promise<Presentation> {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) throw new ValidationError("title is required");
  const html = validateHtml(input.html);
  const created = await insertPresentation(ctx.client, {
    title,
    product_id: null,
    uploaded_by: ctx.user.id,
    file_url: "/api/v1/presentation/pending/deck.html",
    thumbnail_url: null,
    locale: typeof input.locale === "string" && input.locale.trim() ? input.locale.trim() : "en",
    keywords: [],
    tags: [],
    status: "active",
    metadata: null,
  });
  await upsertDeck(ctx, created.id, html);
  const after = await updatePresentation(ctx.client, created.id, { file_url: deckUrl(created.id) });
  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "create",
    entity_type: "Presentation",
    entity_id: created.id,
    entity_after: { id: created.id, title, format: "html" },
    request_id: ctx.requestId,
  });
  return after ?? created;
}

export async function SavePresentationDeckCommand(ctx: TenantContext, id: string, input: { html?: unknown }): Promise<Presentation> {
  const html = validateHtml(input.html);
  const before = await getPresentationById(ctx.client, id);
  if (!before) throw new NotFoundError("Presentation not found");
  if (before.status !== "active" || before.file_url !== deckUrl(id)) throw new ValidationError("Only an in-app HTML deck can be edited");
  await upsertDeck(ctx, id, html);
  const after = await updatePresentation(ctx.client, id, { file_url: deckUrl(id) });
  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "update",
    entity_type: "Presentation",
    entity_id: id,
    entity_before: { file_url: before.file_url },
    entity_after: { file_url: deckUrl(id), format: "html" },
    request_id: ctx.requestId,
  });
  return after ?? before;
}

export async function GetPresentationDeckQuery(ctx: TenantContext, id: string): Promise<string | null> {
  const res = await ctx.client.query<{ html: string }>(`SELECT d.html FROM presentation_deck d JOIN presentation p ON p.id = d.presentation_id WHERE d.presentation_id = $1 AND p.status = 'active'`, [id]);
  return res.rows[0]?.html ?? null;
}
