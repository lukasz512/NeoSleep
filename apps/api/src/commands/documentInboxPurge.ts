import { withTenant, getActiveTenantSlugs, tenantSlugFromHost, insertAuditLog, listExpiredDocumentInbox, deleteDocumentInbox } from "../db.js";
import { deletePartnerDocument } from "../services/partnerDocuments.js";

/**
 * CORE-484 retention (decision D4): a file nobody approved within 7 days is deleted from the
 * private bucket and the table. Attached files are the patient's now and are never touched here.
 * Safe to repeat: an already-missing object is not an error and the row is removed either way.
 */

export interface DocumentInboxPurgeResult {
  deleted: number;
  storageFailures: number;
}

export async function RunDocumentInboxPurgeForTenant(slug: string, now: Date = new Date()): Promise<DocumentInboxPurgeResult> {
  return withTenant(slug, async (client) => {
    const expired = await listExpiredDocumentInbox(client, now);
    let storageFailures = 0;
    for (const row of expired) {
      try {
        await deletePartnerDocument(row.path);
      } catch (err) {
        // Keep the row: the next run retries, so the object is never left without a record.
        storageFailures += 1;
        console.warn(`[document-inbox-purge] '${slug}' object delete failed:`, err instanceof Error ? err.message : String(err));
        continue;
      }
      await deleteDocumentInbox(client, row.id);
      await insertAuditLog(client, {
        action: "delete",
        entity_type: "DocumentInbox",
        entity_id: row.id,
        metadata: { reason: "expired" },
      });
    }
    return { deleted: expired.length - storageFailures, storageFailures };
  });
}

export interface DocumentInboxPurgeAllResult {
  tenants: Record<string, DocumentInboxPurgeResult | { error: string }>;
  tenantsFailed: number;
}

/** Every active tenant; one tenant's failure doesn't stop the others. */
export async function RunDocumentInboxPurgeAllTenants(now: Date = new Date()): Promise<DocumentInboxPurgeAllResult> {
  const tenants: DocumentInboxPurgeAllResult["tenants"] = {};
  let tenantsFailed = 0;
  for (const slug of new Set([tenantSlugFromHost(""), ...(await getActiveTenantSlugs())])) {
    try {
      tenants[slug] = await RunDocumentInboxPurgeForTenant(slug, now);
    } catch (err) {
      tenantsFailed += 1;
      tenants[slug] = { error: err instanceof Error ? err.message : String(err) };
      console.error(`[document-inbox-purge] tenant '${slug}' failed:`, err);
    }
  }
  return { tenants, tenantsFailed };
}
