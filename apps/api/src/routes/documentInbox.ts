import { Router, type Router as RouterType, type Request, type Response } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireStudyRole } from "../middleware/requireClinicalRole.js";
import { withTenant, tenantSlugFromHost } from "../db.js";
import { buildContext } from "../context/TenantContext.js";
import { ValidationError } from "../errors.js";
import {
  CreateDocumentInboxCommand,
  ConfirmDocumentInboxUploadCommand,
  AttachDocumentInboxCommand,
  DismissDocumentInboxCommand,
} from "../commands/documentInbox.js";
import { GetWaitingDocumentsQuery, GetDocumentProposalsQuery, SearchPatientsForInboxQuery } from "../queries/documentInbox.js";
import { routeParam } from "./utils.js";

/**
 * Document inbox (CORE-484): files dropped on the global search wait here for a person to
 * approve an action. Patient documents are health data, so the same roles as the patient
 * Documents tab (admin, doctor, manager) and the same patient-scope check on attach.
 */
export const documentInboxRouter: RouterType = Router();

function idParam(req: Request): string {
  const id = routeParam(req, "id")?.trim();
  if (!id) throw new ValidationError("Missing id");
  return id;
}

// POST /api/v1/document-inbox: registers a file and returns a one-shot signed upload URL
documentInboxRouter.post(
  "/document-inbox",
  requireStudyRole,
  asyncHandler(async (req: Request, res: Response) => {
    const { filename, mimeType, sizeBytes } = req.body ?? {};
    if (typeof filename !== "string" || typeof mimeType !== "string" || typeof sizeBytes !== "number") {
      throw new ValidationError("filename, mimeType and sizeBytes are required");
    }
    const slug = tenantSlugFromHost(req.hostname);
    const created = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return CreateDocumentInboxCommand(ctx, { filename, mimeType, sizeBytes });
    });
    res.status(201).json(created);
  })
);

// POST /api/v1/document-inbox/:id/uploaded: the browser finished the upload
documentInboxRouter.post(
  "/document-inbox/:id/uploaded",
  requireStudyRole,
  asyncHandler(async (req: Request, res: Response) => {
    const id = idParam(req);
    const slug = tenantSlugFromHost(req.hostname);
    await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      await ConfirmDocumentInboxUploadCommand(ctx, id);
    });
    res.status(204).end();
  })
);

// GET /api/v1/document-inbox: the caller's own waiting files, with the day they are deleted
documentInboxRouter.get(
  "/document-inbox",
  requireStudyRole,
  asyncHandler(async (req: Request, res: Response) => {
    const slug = tenantSlugFromHost(req.hostname);
    const items = await withTenant(slug, async (client) => GetWaitingDocumentsQuery(await buildContext(req, client, slug)));
    res.set("Cache-Control", "no-store");
    res.json(items);
  })
);

// POST /api/v1/document-inbox/patient-search {q, birthDate?}: manual patient pick (CORE-512). Name only, never an ID number.
// A POST body, not a query string (CORE-546): a patient's name and birth date would otherwise land in URLs, access logs and history.
documentInboxRouter.post(
  "/document-inbox/patient-search",
  requireStudyRole,
  asyncHandler(async (req: Request, res: Response) => {
    const q = typeof req.body?.q === "string" ? req.body.q : "";
    const birthDate = typeof req.body?.birthDate === "string" ? req.body.birthDate : undefined;
    const slug = tenantSlugFromHost(req.hostname);
    const hits = await withTenant(slug, async (client) => SearchPatientsForInboxQuery(await buildContext(req, client, slug), { q, birthDate }));
    res.set("Cache-Control", "no-store");
    res.json(hits);
  })
);

// GET /api/v1/document-inbox/:id/proposals: candidates from the file name (never the content)
documentInboxRouter.get(
  "/document-inbox/:id/proposals",
  requireStudyRole,
  asyncHandler(async (req: Request, res: Response) => {
    const id = idParam(req);
    const slug = tenantSlugFromHost(req.hostname);
    const proposals = await withTenant(slug, async (client) => GetDocumentProposalsQuery(await buildContext(req, client, slug), id));
    res.set("Cache-Control", "no-store");
    res.json(proposals);
  })
);

// POST /api/v1/document-inbox/:id/attach {patientId}: the person's approval
documentInboxRouter.post(
  "/document-inbox/:id/attach",
  requireStudyRole,
  asyncHandler(async (req: Request, res: Response) => {
    const id = idParam(req);
    const patientId: unknown = req.body?.patientId;
    if (typeof patientId !== "string" || !patientId.trim()) throw new ValidationError("patientId is required");
    const slug = tenantSlugFromHost(req.hostname);
    const result = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      return AttachDocumentInboxCommand(ctx, id, patientId.trim());
    });
    res.json(result);
  })
);

// DELETE /api/v1/document-inbox/:id: dismiss, deletes the file
documentInboxRouter.delete(
  "/document-inbox/:id",
  requireStudyRole,
  asyncHandler(async (req: Request, res: Response) => {
    const id = idParam(req);
    const slug = tenantSlugFromHost(req.hostname);
    await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      await DismissDocumentInboxCommand(ctx, id);
    });
    res.status(204).end();
  })
);
