import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { join, dirname } from "path";
import type { PoolClient } from "pg";
import { getDb } from "./connection.js";
import { withTenant } from "./tenant.js";

/**
 * CORE-521: the MX sales deck (Spanish, "NeoSleep") is shipped as one self-contained HTML
 * document (CSS + slides + images inlined) and seeded into the presentation tables of every
 * active tenant that operates in Mexico. It lives in a file, not in a .sql migration, because
 * the body is ~5.6 MB. The seed is idempotent (keyed by metadata.seed). A shipped fix refreshes
 * a stored copy nobody edited; an edited deck is never overwritten, so an admin's changes in the
 * in-app editor survive a restart.
 */
const MX_DECK_FILE = join(dirname(fileURLToPath(import.meta.url)), "../../seed/mx-deck.html");
export const MX_DECK_SEED_KEY = "mx-deck";
export const MX_DECK_TITLE = "NeoSleep: medicina del sueño, tecnología y plataformas";

let cachedHtml: string | undefined;
function readDeck(): string {
  cachedHtml ??= readFileSync(MX_DECK_FILE, "utf8");
  return cachedHtml;
}

/** Soft-deletes extra seeded copies nobody edited, keeping the oldest one (repairs the rows the unlocked first release wrote). */
async function hideDuplicates(client: PoolClient): Promise<void> {
  await client.query(
    `UPDATE presentation p SET deleted_at = now(), updated_at = now()
      WHERE p.metadata->>'seed' = $1 AND p.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM presentation_deck d WHERE d.presentation_id = p.id AND d.updated_by IS NOT NULL)
        AND EXISTS (SELECT 1 FROM presentation o
                     WHERE o.metadata->>'seed' = $1 AND o.deleted_at IS NULL AND (o.created_at, o.id) < (p.created_at, p.id))`,
    [MX_DECK_SEED_KEY]
  );
}

/** NEO-334: brings copies nobody edited in the app (updated_by is null) up to the shipped file. */
async function refreshUntouched(client: PoolClient): Promise<void> {
  await client.query(
    `UPDATE presentation_deck d SET html = $2, updated_at = now()
       FROM presentation p
      WHERE p.id = d.presentation_id AND p.metadata->>'seed' = $1 AND p.deleted_at IS NULL
        AND d.updated_by IS NULL AND d.html IS DISTINCT FROM $2`,
    [MX_DECK_SEED_KEY, readDeck()]
  );
}

/** Inserts the MX deck into the tenant the client is already scoped to. Returns the presentation id, or null when it was already there. */
export async function seedMxDeck(client: PoolClient): Promise<string | null> {
  // Several API instances boot at once; without this lock each sees "not seeded" and inserts its own copy.
  await client.query(`SELECT pg_advisory_xact_lock(hashtext('seed:' || $1 || ':' || current_schema()))`, [MX_DECK_SEED_KEY]);
  const existing = await client.query(`SELECT 1 FROM presentation WHERE metadata->>'seed' = $1 LIMIT 1`, [MX_DECK_SEED_KEY]);
  if (existing.rows.length > 0) {
    await hideDuplicates(client);
    await refreshUntouched(client);
    return null;
  }
  const created = await client.query<{ id: string }>(
    `INSERT INTO presentation (title, uploaded_by, file_url, locale, keywords, tags, status, metadata)
     VALUES ($1, NULL, '/api/v1/presentation/pending/deck.html', 'mx', '{}'::text[], ARRAY['deck','mx']::text[], 'active', $2::jsonb)
     RETURNING id`,
    [MX_DECK_TITLE, JSON.stringify({ seed: MX_DECK_SEED_KEY })]
  );
  const id = created.rows[0]!.id;
  await client.query(`INSERT INTO presentation_deck (presentation_id, html) VALUES ($1, $2)`, [id, readDeck()]);
  await client.query(`UPDATE presentation SET file_url = $2 WHERE id = $1`, [id, `/api/v1/presentation/${id}/deck.html`]);
  return id;
}

/** Startup hook: seed every active tenant whose markets include MX. A failing tenant is logged, never fatal. */
export async function seedMxDeckForTenants(): Promise<void> {
  const { rows } = await getDb().query<{ slug: string }>(
    `SELECT slug FROM platform.tenants WHERE status = 'active' AND 'MX' = ANY(country_codes) ORDER BY slug`
  );
  for (const { slug } of rows) {
    try {
      const id = await withTenant(slug, (client) => seedMxDeck(client));
      if (id) console.log(`[seed] MX deck added to ${slug}`);
    } catch (err) {
      console.error(`[seed] MX deck for ${slug} failed:`, err instanceof Error ? err.message : err);
    }
  }
}
