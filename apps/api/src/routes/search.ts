import { Router, type Router as RouterType } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { searchLimiter } from "../middleware/rateLimiter.js";
import { insertAuditLog, tenantSlugFromHost, withTenant } from "../db.js";
import { ValidationError } from "../errors.js";
import { buildContext } from "../context/TenantContext.js";
import { GetPatientListQuery } from "../queries/patient.js";
import { GetPractitionerListQuery } from "../queries/practitioner.js";
import { GetOrganizationListQuery } from "../queries/organization.js";

/**
 * Global search (CORE-292). Reuses the list queries, so each role sees exactly what it sees
 * on the list endpoints. The term goes in the body (never in a URL or access log) and is
 * NOT stored in the audit trail (length and counts only).
 */

export const MIN_TERM_CHARS = 2;
export const MAX_TERM_CHARS = 100;
const PER_GROUP = 5;

export interface SearchHit {
  id: string;
  label: string;
  sublabel: string;
  region: string;
}

export interface PatientHit extends SearchHit {
  gender: string | null;
  age: number | null;
  /** Delivered documents: done of total. Null when the tenant has no document forms. */
  docs: { done: number; total: number } | null;
  /** Diagnosis code, only for the doctor role (clinical data, not for sales roles). */
  diagnosis: string | null;
}

export interface PractitionerHit extends SearchHit {
  specialty: string;
  institution: string;
}

/** The ICD-10 code out of the stored JSON ({"code": "G47.3"}); null when absent. */
function diagnosisCode(value: Record<string, unknown> | null): string | null {
  const code = value?.code;
  return typeof code === "string" && code.trim() ? code.trim() : null;
}

/** Whole years since the date of birth; null for a missing, malformed or future date. The DOB itself is never returned. */
export function ageFromDob(dob: string | null | undefined, now: Date = new Date()): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}/.test(dob)) return null;
  const y = Number(dob.slice(0, 4));
  const m = Number(dob.slice(5, 7));
  const d = Number(dob.slice(8, 10));
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

export const searchRouter: RouterType = Router();

searchRouter.post(
  "/search",
  requireAuth,
  searchLimiter,
  asyncHandler(async (req, res) => {
    const raw: unknown = req.body?.term;
    if (typeof raw !== "string") throw new ValidationError("term is required");
    const term = raw.trim();
    if (term.length < MIN_TERM_CHARS || term.length > MAX_TERM_CHARS) {
      throw new ValidationError(`term must be ${MIN_TERM_CHARS}-${MAX_TERM_CHARS} characters`);
    }

    const slug = tenantSlugFromHost(req.hostname);
    const page = { search: term, page: 1, limit: PER_GROUP };

    const result = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      // Sequential: one pg client can't run queries concurrently.
      const patients = await GetPatientListQuery(ctx, page);
      const practitioners = await GetPractitionerListQuery(ctx, page);
      const organizations = await GetOrganizationListQuery(ctx, page);
      const out = {
        patients: patients.items.map((p): PatientHit => {
          const documents = p.intake_forms.filter((f) => f.category === "document");
          const diagnosis = ctx.user.role === "doctor" ? diagnosisCode(p.diagnosis_code) : null;
          return {
            id: p.id,
            label: p.name,
            sublabel: diagnosis ?? "",
            region: p.region,
            gender: p.gender,
            age: ageFromDob(p.date_of_birth),
            docs: documents.length > 0 ? { done: documents.filter((f) => f.done).length, total: documents.length } : null,
            diagnosis,
          };
        }),
        practitioners: practitioners.items.map(
          (p): PractitionerHit => ({
            id: p.id,
            label: p.name,
            sublabel: p.primary_specialty ?? "",
            region: p.region,
            specialty: p.primary_specialty ?? "",
            institution: p.institution ?? "",
          })
        ),
        organizations: organizations.items.map(
          (o): SearchHit => ({ id: o.id, label: o.name, sublabel: o.city, region: o.region })
        ),
      };
      await insertAuditLog(client, {
        user_id: req.user!.sub,
        action: "search",
        entity_type: "Search",
        outcome: "success",
        metadata: {
          term_chars: term.length,
          counts: {
            patients: out.patients.length,
            practitioners: out.practitioners.length,
            organizations: out.organizations.length,
          },
        },
        user_ip: req.ip,
        user_agent: req.get("user-agent") ?? null,
      });
      return out;
    });

    res.set("Cache-Control", "no-store");
    res.json(result);
  })
);
