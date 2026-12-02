import { withTenant } from "../db.js";

/**
 * The "test" tenant schema is a schema-only clone (scripts/sync-test-schema.ts),
 * so the two library items migration 074 seeds for real tenants are missing.
 * This restores them, idempotently, the same way the migration does.
 */
export async function ensureLibrarySeed(tenantSlug: string): Promise<void> {
  await withTenant(tenantSlug, async (client) => {
    await client.query(
      `INSERT INTO library_item (slug, title_key, subtitle_key, language, sort_order)
       VALUES ('protocolo-atencion', 'user.resources.featured.protocol.title', 'user.resources.featured.protocol.subtitle', 'es', 1),
              ('guia-uso', 'user.resources.featured.guide.title', NULL, 'es', 2)
       ON CONFLICT (slug) DO NOTHING`
    );
    await client.query(
      `INSERT INTO library_item_version (item_id, version_no, static_file, static_cover, slides, edition_date, filename)
       SELECT i.id, 1, s.file, s.cover, s.slides, s.edition::date, s.filename
         FROM library_item i
         JOIN (VALUES
           ('protocolo-atencion', 'files/protocolo-atencion-neosleep.pdf', 'files/protocolo-atencion-neosleep.cover.jpg', 24, NULL, 'protocolo-atencion-neosleep.pdf'),
           ('guia-uso', 'files/guia-uso-neosleep.pdf', 'files/guia-uso-neosleep.cover.jpg', 25, '2026-10-07', 'guia-uso-neosleep.pdf')
         ) AS s(slug, file, cover, slides, edition, filename) ON s.slug = i.slug
        WHERE NOT EXISTS (SELECT 1 FROM library_item_version v WHERE v.item_id = i.id)`
    );
    await client.query(
      `UPDATE library_item i SET current_version_id = v.id
         FROM library_item_version v
        WHERE v.item_id = i.id AND v.version_no = 1 AND i.current_version_id IS NULL`
    );
  });
}
