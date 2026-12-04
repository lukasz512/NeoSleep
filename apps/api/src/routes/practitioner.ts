import { Router, type Router as RouterType, type Request, type Response } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireRole } from "../middleware/requireRole.js";
import { withTenant, tenantSlugFromHost } from "../db.js";
import { buildContext } from "../context/TenantContext.js";
import { resolveFrontendOrigin } from "../utils/frontendOrigin.js";
import { CreatePractitionerCommand, UpdatePractitionerCommand, DeletePractitionerCommand, ActivatePractitionerCommand } from "../commands/practitioner.js";
import {
  LinkPractitionerOrganizationCommand,
  UnlinkPractitionerOrganizationCommand,
  SetPractitionerOrganizationPrimaryCommand,
} from "../commands/practitionerOrganization.js";
import { GetPractitionerListQuery, GetPractitionerByIdQuery } from "../queries/practitioner.js";
import { GetHistoryForPractitionerQuery } from "../queries/auditLog.js";
import { GetPractitionerDocumentsQuery, GetPractitionerDocumentDownloadUrlQuery } from "../queries/entityDocuments.js";
import { ValidationError } from "../errors.js";
import { recentSendStats, latestClicksFor, emailClickView } from "../db/emailSend.js";
import { INVITE_COOLDOWN_SECONDS } from "../env.js";
import { parsePaginationParams, toFilterArray, routeParam } from "./utils.js";

/**
 * Practitioner routes — thin waiters.
 *
 * Each handler does exactly three things:
 *   1. Parse input from req (no validation logic here — commands validate)
 *   2. Build TenantContext inside withTenant() and call a Command or Query
 *   3. Return the result
 *
 * No SQL, no business logic, no audit writes here.
 */

export const practitionerRouter: RouterType = Router();

// ---------------------------------------------------------------------------
// GET /api/v1/practitioner — list practitioners
// ---------------------------------------------------------------------------
practitionerRouter.get(
  "/practitioner",
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const slug = tenantSlugFromHost(req.hostname);
    const { page, limit, sortBy, sortOrder } = parsePaginationParams(req);
    const search = typeof req.query.search === "string" ? req.query.search.trim() : undefined;

    const result = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return GetPractitionerListQuery(ctx, {
        search:      search || undefined,
        specialty:   toFilterArray(req.query.specialty),
        institution: toFilterArray(req.query.institution),
        region:      toFilterArray(req.query.region),
        organization_id: typeof req.query.organization_id === "string" ? req.query.organization_id.trim() || undefined : undefined,
        page,
        limit,
        sortBy,
        sortOrder,
      });
    });
    res.json(result);
  })
);

// ---------------------------------------------------------------------------
// GET /api/v1/practitioner/:id — single practitioner
// ---------------------------------------------------------------------------
practitionerRouter.get(
  "/practitioner/:id",
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    const practitioner = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return GetPractitionerByIdQuery(ctx, id);
    });

    if (!practitioner) { res.status(404).json({ error: "Practitioner not found" }); return; }
    res.json(practitioner);
  })
);

// ---------------------------------------------------------------------------
// GET /api/v1/practitioner/:id/history — audit trail (History tab)
// ---------------------------------------------------------------------------
practitionerRouter.get(
  "/practitioner/:id/history",
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    const history = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return GetHistoryForPractitionerQuery(ctx, id);
    });

    res.json(history);
  })
);

// ---------------------------------------------------------------------------
// GET /api/v1/practitioner/:id/documents — Documents tab
// ---------------------------------------------------------------------------
practitionerRouter.get(
  "/practitioner/:id/documents",
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    const documents = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return GetPractitionerDocumentsQuery(ctx, id);
    });
    res.json(documents);
  })
);

// ---------------------------------------------------------------------------
// GET /api/v1/practitioner/:id/documents/:documentId/download — short-lived signed URL
// ---------------------------------------------------------------------------
practitionerRouter.get(
  "/practitioner/:id/documents/:documentId/download",
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    const documentId = routeParam(req, "documentId")?.trim();
    if (!id || !documentId) throw new ValidationError("Missing practitioner id or document id");

    const slug = tenantSlugFromHost(req.hostname);
    const url = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return GetPractitionerDocumentDownloadUrlQuery(ctx, id, documentId);
    });
    res.json({ url });
  })
);

// ---------------------------------------------------------------------------
// POST /api/v1/practitioner/:id/organizations — link a clinic affiliation
// DELETE /api/v1/practitioner/:id/organizations/:orgId — unlink
// PATCH /api/v1/practitioner/:id/organizations/:orgId/primary — set primary
//   (dual-scoped: admin/manager set the global default, rep sets their own —
//   see commands/practitionerOrganization.ts's file doc comment)
//
// Narrower RBAC than the rest of this router (admin/manager/rep only, no
// kam/msl) — deliberate, matches the ticket text and Łukasz's RBAC
// confirmation; see docs/stories/pwa-medico-view.md.
// ---------------------------------------------------------------------------
practitionerRouter.post(
  "/practitioner/:id/organizations",
  requireRole("admin", "manager", "rep"),
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    const body = req.body as { organization_id?: string; role?: string };

    const organizations = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return LinkPractitionerOrganizationCommand(ctx, id, {
        organization_id: typeof body.organization_id === "string" ? body.organization_id : "",
        role:             typeof body.role === "string" ? body.role : null,
      });
    });

    res.status(201).json({ organizations });
  })
);

practitionerRouter.delete(
  "/practitioner/:id/organizations/:orgId",
  requireRole("admin", "manager", "rep"),
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    const orgId = routeParam(req, "orgId")?.trim();
    if (!id || !orgId) throw new ValidationError("Missing practitioner id or organization id");

    const slug = tenantSlugFromHost(req.hostname);
    const organizations = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return UnlinkPractitionerOrganizationCommand(ctx, id, orgId);
    });

    res.json({ organizations });
  })
);

practitionerRouter.patch(
  "/practitioner/:id/organizations/:orgId/primary",
  requireRole("admin", "manager", "rep"),
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    const orgId = routeParam(req, "orgId")?.trim();
    if (!id || !orgId) throw new ValidationError("Missing practitioner id or organization id");

    const slug = tenantSlugFromHost(req.hostname);
    const result = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return SetPractitionerOrganizationPrimaryCommand(ctx, id, orgId);
    });

    res.json(result);
  })
);

// ---------------------------------------------------------------------------
// POST /api/v1/practitioner — create practitioner
// ---------------------------------------------------------------------------
practitionerRouter.post(
  "/practitioner",
  requireRole("admin", "manager", "kam", "msl", "rep"),
  asyncHandler(async (req: Request, res: Response) => {
    const slug = tenantSlugFromHost(req.hostname);
    const body = req.body as {
      first_name?: string; last_name?: string; salutation?: string;
      email?: string; phone?: string; primary_specialty?: string;
      specialty?: string; // legacy alias
      organization_id?: string;
      institution?: string; region?: string; territory_id?: string | null; country_code?: string;
      influence_tier?: string; language?: string;
      national_ids?: Record<string, string>;
      social_links?: Record<string, unknown>;
      lead_id?: string;
    };

    const practitioner = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return CreatePractitionerCommand(ctx, {
        first_name:        typeof body.first_name === "string" ? body.first_name.trim() : "",
        last_name:         typeof body.last_name  === "string" ? body.last_name.trim()  : "",
        salutation:        typeof body.salutation        === "string" ? body.salutation               : null,
        email:             typeof body.email             === "string" ? body.email.trim()             : null,
        phone:             typeof body.phone             === "string" ? body.phone.trim()             : null,
        primary_specialty: typeof body.primary_specialty === "string" ? body.primary_specialty        : null,
        specialty:         typeof body.specialty         === "string" ? body.specialty                : null,
        organization_id:   typeof body.organization_id    === "string" ? body.organization_id          : undefined,
        institution:       typeof body.institution       === "string" ? body.institution              : null,
        region:            typeof body.region            === "string" ? body.region                   : undefined,
        territory_id:      typeof body.territory_id === "string" ? body.territory_id : null,
        country_code:      typeof body.country_code      === "string" ? body.country_code             : null,
        influence_tier:    typeof body.influence_tier    === "string" ? body.influence_tier           : undefined,
        language:          typeof body.language          === "string" ? body.language                 : null,
        national_ids:      body.national_ids ?? null,
        social_links:      body.social_links ?? null,
        lead_id:           typeof body.lead_id           === "string" ? body.lead_id.trim()           : null,
      });
    });

    res.status(201).json(practitioner);
  })
);

// ---------------------------------------------------------------------------
// PATCH /api/v1/practitioner/:id — update practitioner
// ---------------------------------------------------------------------------
practitionerRouter.patch(
  "/practitioner/:id",
  requireRole("admin", "manager", "kam", "msl", "rep"),
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    const body = req.body as {
      first_name?: string; last_name?: string; salutation?: string;
      email?: string; phone?: string; primary_specialty?: string;
      specialty?: string; // legacy alias
      organization_id?: string;
      institution?: string; region?: string; territory_id?: string | null;
      influence_tier?: string; language?: string;
      national_ids?: Record<string, string>;
      social_links?: Record<string, unknown>;
      status?: "pending_approval" | "invited" | "active" | "inactive";
    };

    const practitioner = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return UpdatePractitionerCommand(ctx, id, {
        first_name:        typeof body.first_name === "string" ? body.first_name.trim() : undefined,
        last_name:         typeof body.last_name  === "string" ? body.last_name.trim()  : undefined,
        salutation:        typeof body.salutation        === "string" ? body.salutation        : undefined,
        email:             typeof body.email             === "string" ? body.email             : undefined,
        phone:             typeof body.phone             === "string" ? body.phone             : undefined,
        primary_specialty: typeof body.primary_specialty === "string" ? body.primary_specialty : undefined,
        specialty:         typeof body.specialty         === "string" ? body.specialty         : undefined,
        organization_id:   typeof body.organization_id    === "string" ? body.organization_id   : undefined,
        institution:       typeof body.institution       === "string" ? body.institution       : undefined,
        region:            typeof body.region            === "string" ? body.region            : undefined,
        territory_id:      body.territory_id !== undefined ? body.territory_id : undefined,
        influence_tier:    typeof body.influence_tier    === "string" ? body.influence_tier    : undefined,
        language:          typeof body.language          === "string" ? body.language          : undefined,
        national_ids:      body.national_ids !== undefined ? body.national_ids : undefined,
        social_links:      body.social_links !== undefined ? body.social_links : undefined,
        status:            body.status !== undefined ? body.status : undefined,
      });
    });

    if (!practitioner) { res.status(404).json({ error: "Practitioner not found" }); return; }
    res.json(practitioner);
  })
);

// ---------------------------------------------------------------------------
// POST /api/v1/practitioner/:id/activate — "training/capacitation finished":
// pending_approval|invited -> invited, provisions the linked doctor-role user
// account (or reuses one already provisioned) and sends/resends the "set
// your password" invite email. This IS the resend action too — see
// ActivatePractitionerCommand's own doc comment and
// docs/stories/practitioner-invite-resend.md.
// ---------------------------------------------------------------------------
practitionerRouter.post(
  "/practitioner/:id/activate",
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    const practitioner = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return ActivatePractitionerCommand(ctx, id, resolveFrontendOrigin(req), req.body?.language);
    });

    if (!practitioner) { res.status(404).json({ error: "Practitioner not found" }); return; }
    res.json(practitioner);
  })
);

// ---------------------------------------------------------------------------
// GET /api/v1/practitioner/:id/email-sends — NEO-273: invite delivery log for
// the Activate/Resend modal, plus the seconds left in the resend cooldown so
// the modal can start its countdown without a failed send.
// ---------------------------------------------------------------------------
practitionerRouter.get(
  "/practitioner/:id/email-sends",
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    const result = await withTenant(slug, async (client) => {
      const { rows } = await client.query(
        `SELECT s.id, s.kind, s.sent_to_masked, s.status, s.status_detail, s.status_at, s.created_at,
                (SELECT NULLIF(concat_ws(' ', i.first_name, i.last_name), '')
                   FROM users u JOIN identities i ON i.id = u.identity_id WHERE u.id = s.sent_by) AS sent_by_name,
                (SELECT count(*)::int FROM email_click c WHERE c.email_send_id = s.id) AS click_count
           FROM email_send s
          WHERE s.recipient_type = 'practitioner' AND s.recipient_id = $1
            AND s.kind IN ('partner_invite', 'partner_thank_you')
          ORDER BY s.created_at DESC LIMIT 50`,
        [id]
      );
      const { lastAt } = await recentSendStats(client, "practitioner", id, "partner_invite");
      const cooldownLeft = lastAt
        ? Math.max(0, Math.ceil(INVITE_COOLDOWN_SECONDS - (Date.now() - lastAt.getTime()) / 1000))
        : 0;
      const clicks = await latestClicksFor(client, rows.map((r: { id: string }) => r.id));
      const sends = rows.map((r: { id: string }) => {
        const c = clicks.get(r.id);
        return { ...r, last_click: emailClickView(c) };
      });
      return { sends, cooldownSeconds: cooldownLeft };
    });
    res.json(result);
  })
);

// ---------------------------------------------------------------------------
// DELETE /api/v1/practitioner/:id — soft delete (admin-only, matches frontend gating)
// ---------------------------------------------------------------------------
practitionerRouter.delete(
  "/practitioner/:id",
  requireRole("admin", "manager"),
  asyncHandler(async (req: Request, res: Response) => {
    const id = routeParam(req, "id")?.trim();
    if (!id) throw new ValidationError("Missing practitioner id");

    const slug = tenantSlugFromHost(req.hostname);
    await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      await DeletePractitionerCommand(ctx, id);
    });

    res.json({ success: true });
  })
);
