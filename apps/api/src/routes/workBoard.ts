import {
  Router,
  type Router as RouterType,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { draftTicket, MAX_NOTE_CHARS } from "../ai/draftTicket.js";
import { AiUnavailableError } from "../ai/provider.js";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import multer from "multer";
import { asyncHandler } from "../middleware/errorHandler.js";
import type { DiagnosticInsert } from "../db/diagnostic.js";
import { syncErrorTicket } from "../services/errorTickets.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { workCaptureLimiter } from "../middleware/rateLimiter.js";
import {
  WORK_ATTACHMENT_MAX_BYTES,
  WORK_VIDEO_MAX_BYTES,
  WORK_CI_STATES,
  WORK_LABEL_COLORS,
  WORK_LINK_KINDS,
  WORK_SESSION_LABEL,
  WORK_STATUSES,
  WORK_REVIEW_DECISIONS,
  addWorkItemComment,
  applyBacklogReview,
  countSessionApprovals,
  SESSION_APPROVED_PER_WEEK,
  applyWorkGitStates,
  createWorkItem,
  deleteWorkAttachment,
  getWorkAttachment,
  workAttachmentPathTaken,
  getWorkItem,
  insertSessionToken,
  insertWorkAttachment,
  isPlatformStaff,
  listWorkAttachments,
  listWorkItemEvents,
  listWorkPeople,
  listSessionTokens,
  listWorkItems,
  archiveClosedWorkItems,
  decodeWorkCursor,
  WORK_CLOSED_STATUSES,
  listWorkLabels,
  listWorkTeams,
  parseWorkItemKey,
  recordWorkVerifyResult,
  presentWorkItem,
  AC_TEST_STATUSES,
  type WorkAcEntry,
  type AcTestStatus,
  requeueWorkVerify,
  voidWorkVerifyRun,
  revokeSessionToken,
  WorkVerifyConflictError,
  type WorkVerifyResult,
  updateWorkItem,
  updateWorkLabel,
  touchSessionToken,
  workTeamExists,
  type WorkActor,
  type WorkAttachmentRow,
  type WorkCiState,
  type WorkGitReport,
  type WorkItemRowPatch,
  type WorkItemRow,
  type WorkLabelColor,
  type WorkLink,
  type WorkLinkKind,
  type WorkReviewAnswer,
  type WorkStatus,
} from "../db.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../errors.js";
import {
  createPartnerDocumentUploadUrl,
  deletePartnerDocument,
  getPartnerDocumentSignedUrl,
  statPartnerDocument,
  uploadPartnerDocument,
} from "../services/partnerDocuments.js";
import { platformAuditActor, routeParam } from "./utils.js";

/**
 * Platform work board (CORE-177, docs/stories/platform-work-board.md): the kanban that
 * replaces Linear. Three kinds of caller:
 *  - a platform admin (platform.users owner/admin), signed in as usual: may do anything;
 *  - the nightly agent, with `X-Agent-Token` (its SHA-256 is WORK_BOARD_AGENT_TOKEN_SHA256):
 *    never sees Triage, may comment, add links, set the branch and make only the moves in
 *    AGENT_MOVES. Approving a spec and closing work stay human (segregation of duties);
 *  - a Claude Code session, with `X-Session-Token` (one per device, issued and revoked on the
 *    board, CORE-187): creates its own ticket straight into Building with the `session` label,
 *    comments, links, sets the branch and hands over to Needs Review. Never closes, never
 *    edits the text, never sees Triage. Two exceptions (CORE-234): it may carry Łukasz's
 *    backlog-review answers to Backlog tickets (a cancel only once a second form confirmed it),
 *    and move the picks he clicked from Backlog to Approved, three a week at most.
 * A ticket enters Approved only with a priority and a Done when, whoever moves it.
 * Tenant users get 403; the board holds no tenant or patient data.
 */

export const workBoardRouter: RouterType = Router();

export const AGENT_TOKEN_HEADER = "x-agent-token";
export const SESSION_TOKEN_HEADER = "x-session-token";
export const SESSION_LABEL = WORK_SESSION_LABEL;

/** The only status moves the agent may make: spec written, build started, build finished or given back. */
export const AGENT_MOVES: Readonly<
  Partial<Record<WorkStatus, readonly WorkStatus[]>>
> = {
  to_spec: ["spec_ready"],
  approved: ["building"],
  building: ["needs_review", "approved"],
  // CORE-454: the daily sweep returns an abandoned card, with the reason commented. Never to Done.
  needs_review: ["backlog"],
};

/** CORE-731: what the agent's one allowed create (a red-CI report) always looks like. */
export const CI_RED_TEAM = "CORE";
export const CI_RED_LABEL = "ci-red";
const CI_RED_PRIORITY = 1;

const AGENT_FIELDS = new Set([
  "status",
  "add_links",
  "branch",
  "before_after",
  "ac_map",
  "evidence",
  "ready_to_close",
]);
const READY_LABEL = "ready-to-close";
const BEFORE_AFTER_MAX = 2000;

/**
 * CORE-388: a session closes a ticket only with this proof; the ids mirror .claude/done-checklist.json.
 * Enforced here, so no client (CLI, hook, worker) can skip the Definition of Done.
 */
const DONE_CHECKLIST_IDS = [
  "story_acs",
  "new_test",
  "tests_green",
  "reviewed",
  "handover",
  "landed",
  "no_hold",
] as const;

function requireDoneEvidence(
  body: Record<string, unknown>,
  current: {
    git_sha: string | null;
    verify_state: string | null;
    labels: string[];
    before_after: string | null;
    ac_map: { tests?: unknown[] }[] | null;
    links: { kind: string }[];
  },
): string {
  const ev = body.evidence as
    | { ci_sha?: unknown; checklist?: Record<string, unknown> }
    | undefined;
  const refuse = (why: string): never => {
    throw new ForbiddenError(`Done needs evidence: ${why}`);
  };
  if (!ev || typeof ev !== "object") return refuse("send { ci_sha, checklist }");
  if (
    typeof ev.ci_sha !== "string" ||
    !/^[0-9a-f]{40}$/.test(ev.ci_sha) ||
    ev.ci_sha !== current.git_sha
  ) {
    return refuse("ci_sha must be the ticket's current commit");
  }
  const open = DONE_CHECKLIST_IDS.filter((id) => ev.checklist?.[id] !== true);
  if (open.length > 0) return refuse(`checklist items open: ${open.join(", ")}`);
  if (current.verify_state !== "pass") return refuse("verification has not passed");
  if (current.labels.some((l) => l.toLowerCase() === "hold"))
    return refuse("the ticket has a hold label");
  if (!current.links.some((l) => l.kind === "artifact"))
    return refuse("no Artifact link");
  if (!current.before_after?.trim()) return refuse("no before/after on the card");
  if (
    !current.ac_map ||
    current.ac_map.length === 0 ||
    current.ac_map.some((e) => !e.tests || e.tests.length === 0)
  ) {
    return refuse("every AC needs a test");
  }
  return JSON.stringify({ ci_sha: ev.ci_sha, checklist: ev.checklist });
}

/**
 * A session picks work up (Building) and hands it over (Needs Review); closed work stays closed.
 * It may also move a pick from Backlog to Approved, SESSION_APPROVED_PER_WEEK at most (D2).
 */
const SESSION_TARGETS: readonly WorkStatus[] = ["building", "needs_review"];
const SESSION_CLOSED: readonly WorkStatus[] = ["done", "canceled"];
/** Same limit the old Linear ticket-format hook enforced (NEO-84). */
const MAX_SESSION_TICKET = 1500;
const MAX_TITLE = 200;
const MAX_BODY = 5000;
const MAX_COMMENT = 5000;
const MAX_LINKS = 20;
const MAX_LABELS = 10;
const MAX_LABEL = 40;
/** One git report names every ticket ever cited in a commit. */
const MAX_GIT_REPORTS = 5000;
const GIT_SHA_RE = /^[0-9a-f]{7,40}$/;
const MAX_REVIEW_DECISIONS = 50;
const REVIEW_FORM_RE = /^[\w.-]{1,60}$/;
/** Long enough to look at a screenshot, short enough that a leaked link soon dies (CORE-192). */
const ATTACHMENT_URL_SECONDS = 600;
const ATTACHMENT_MIME_RE = /^image\/[a-z0-9.+-]+$/;
const VIDEO_MIME_RE = /^video\/[a-z0-9.+-]+$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: WORK_ATTACHMENT_MAX_BYTES, files: 1 },
});

/** Runs multer and reports its failures as a 400 instead of a 500. */
function parseFile(req: Request, res: Response, next: NextFunction): void {
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(
        new ValidationError(
          err.code === "LIMIT_FILE_SIZE"
            ? "file is larger than 10 MB"
            : `invalid upload: ${err.message}`,
          "file",
        ),
      );
      return;
    }
    next(err);
  });
}

/** WORK_BOARD_AGENT_TOKEN_SHA256 holds one or more comma-separated hashes, so a token can be added without rotating the others. */
function agentTokenMatches(token: string): boolean {
  const hashes = (process.env.WORK_BOARD_AGENT_TOKEN_SHA256 ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^[0-9a-f]{64}$/.test(h));
  const actual = createHash("sha256").update(token).digest();
  return hashes.some((h) => timingSafeEqual(actual, Buffer.from(h, "hex")));
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Sets res.locals.actor, or answers 401/403. */
function requireBoardActor(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const sessionToken = req.header(SESSION_TOKEN_HEADER);
  if (sessionToken !== undefined) {
    touchSessionToken(sha256Hex(sessionToken))
      .then((row) => {
        if (!row) {
          res.status(401).json({ error: "Authentication required" });
          return;
        }
        res.locals.actor = {
          name: `session:${row.name}`,
          kind: "session",
        } satisfies WorkActor;
        next();
      })
      .catch(next);
    return;
  }
  const agentToken = req.header(AGENT_TOKEN_HEADER);
  if (agentToken !== undefined) {
    if (!agentTokenMatches(agentToken)) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    res.locals.actor = { name: "agent", kind: "agent" } satisfies WorkActor;
    next();
    return;
  }
  requireAuth(req, res, () => {
    isPlatformStaff(req.user?.email)
      .then((ok) => {
        if (!ok) throw new ForbiddenError("Platform staff only");
        res.locals.actor = {
          name: req.user!.email ?? req.user!.sub,
          kind: "human",
        } satisfies WorkActor;
        next();
      })
      .catch(next);
  });
}

/**
 * CORE-350: the board lives on prod. The old API sets WORK_BOARD_FROZEN=1 so its copy stays
 * readable but takes no writes. Read per request, so a redeploy is the only switch needed.
 */
const boardIsReadOnly = (): boolean => process.env.WORK_BOARD_FROZEN === "1";

workBoardRouter.use("/platform/work", (req, res, next) => {
  const readOnly = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
  if (boardIsReadOnly() && !readOnly) {
    res.status(503).json({ error: "The work board is frozen on this server; it moved to prod.", code: "WORK_BOARD_READ_ONLY" });
    return;
  }
  next();
});

workBoardRouter.use("/platform/work", requireBoardActor);

function actorOf(res: Response): WorkActor {
  return res.locals.actor as WorkActor;
}

function field(body: unknown, name: string): unknown {
  return body && typeof body === "object"
    ? (body as Record<string, unknown>)[name]
    : undefined;
}

function hasField(body: unknown, name: string): boolean {
  return (
    !!body &&
    typeof body === "object" &&
    Object.prototype.hasOwnProperty.call(body, name)
  );
}

function requiredTitle(value: unknown): string {
  const title = typeof value === "string" ? value.trim() : "";
  if (!title) throw new ValidationError("title is required", "title");
  if (title.length > MAX_TITLE)
    throw new ValidationError(
      `title is longer than ${MAX_TITLE} characters`,
      "title",
    );
  return title;
}

function optionalBody(value: unknown, name: string): string | null {
  if (value === null) return null;
  if (typeof value !== "string")
    throw new ValidationError(`${name} must be text`, name);
  if (value.length > MAX_BODY)
    throw new ValidationError(
      `${name} is longer than ${MAX_BODY} characters`,
      name,
    );
  return value.trim() || null;
}

function statusValue(value: unknown): WorkStatus {
  if (
    typeof value !== "string" ||
    !(WORK_STATUSES as readonly string[]).includes(value)
  ) {
    throw new ValidationError("unknown status", "status");
  }
  return value as WorkStatus;
}

function priorityValue(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 4
  ) {
    throw new ValidationError("priority must be 0-4", "priority");
  }
  return value;
}

function labelsValue(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length > MAX_LABELS ||
    value.some(
      (l) => typeof l !== "string" || !l.trim() || l.trim().length > MAX_LABEL,
    )
  ) {
    throw new ValidationError(
      `labels must be up to ${MAX_LABELS} short texts`,
      "labels",
    );
  }
  return [...new Set((value as string[]).map((l) => l.trim()))];
}

function linksValue(value: unknown): WorkLink[] {
  if (!Array.isArray(value) || value.length > MAX_LINKS)
    throw new ValidationError(
      `links must be a list of up to ${MAX_LINKS}`,
      "links",
    );
  return value.map((raw) => {
    const kind = field(raw, "kind");
    const url = field(raw, "url");
    const title = field(raw, "title");
    if (
      typeof kind !== "string" ||
      !(WORK_LINK_KINDS as readonly string[]).includes(kind)
    ) {
      throw new ValidationError("unknown link kind", "links");
    }
    if (typeof url !== "string" || !/^https:\/\/\S{3,2000}$/.test(url))
      throw new ValidationError("links must be https URLs", "links");
    const link: WorkLink = { kind: kind as WorkLinkKind, url };
    if (typeof title === "string" && title.trim())
      link.title = title.trim().slice(0, 200);
    const state = field(raw, "state");
    if (state !== undefined) {
      if (
        kind !== "ci" ||
        typeof state !== "string" ||
        !(WORK_CI_STATES as readonly string[]).includes(state)
      ) {
        throw new ValidationError(
          `only a ci link has a state (${WORK_CI_STATES.join(" or ")})`,
          "links",
        );
      }
      link.state = state as WorkCiState;
    }
    return link;
  });
}

/** A platform staff member's email (admin or support), or null to unassign. */
async function assigneeValue(value: unknown): Promise<string | null> {
  if (value === null) return null;
  if (typeof value !== "string" || !(await isPlatformStaff(value)))
    throw new ValidationError("assignee must be platform staff", "assignee");
  return value.trim().toLowerCase();
}

function dueDateValue(value: unknown): string | null {
  if (value === null) return null;
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  ) {
    throw new ValidationError("due_date must be YYYY-MM-DD", "due_date");
  }
  return value;
}

function sanitiseFilename(name: string): string {
  const cleaned = name
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^\.+/, "")
    .slice(-100);
  return cleaned || "attachment";
}

/** The storage path stays on the server; the client asks for a signed URL per attachment. */
function publicAttachment({
  path: _path,
  ...rest
}: WorkAttachmentRow): Omit<WorkAttachmentRow, "path"> {
  return rest;
}

function itemKey(req: Request): { team: string; number: number } {
  const raw = routeParam(req, "key") ?? "";
  const parsed = parseWorkItemKey(raw);
  if (!parsed) throw new NotFoundError("Work item", raw);
  return parsed;
}

/** Only people see Triage: for the agent and sessions an untriaged item is answered as not found. */
function hideTriageFromMachines(
  actor: WorkActor,
  item: WorkItemRow | null,
  key: string,
): WorkItemRow {
  if (!item || (actor.kind !== "human" && item.status === "triage"))
    throw new NotFoundError("Work item", key);
  return item;
}

function requireHuman(res: Response): WorkActor {
  const actor = actorOf(res);
  if (actor.kind !== "human")
    throw new ForbiddenError("Only a platform admin can do this");
  return actor;
}

/** A session ticket follows the NEO-84 template: all three sections, short. */
function requireSessionTicket(
  problem: string | null,
  change: string | null,
  doneWhen: string | null,
): void {
  for (const [name, value] of [
    ["problem", problem],
    ["change", change],
    ["done_when", doneWhen],
  ] as const) {
    if (!value)
      throw new ValidationError(
        `${name} is required (Problem / Change / Done when)`,
        name,
      );
  }
  const length =
    (problem ?? "").length + (change ?? "").length + (doneWhen ?? "").length;
  if (length > MAX_SESSION_TICKET) {
    throw new ValidationError(
      `the ticket is ${length} characters (max ${MAX_SESSION_TICKET}); keep it to this change only`,
      "problem",
    );
  }
}

/** The nightly worker reads Approved, so a ticket enters it prepared (board-upkeep-r1 P3, CORE-234). */
function requireReadyForApproved(
  priority: number,
  doneWhen: string | null,
): void {
  if (!priority)
    throw new ValidationError(
      "a ticket enters Approved only with a priority",
      "priority",
    );
  if (!doneWhen?.trim())
    throw new ValidationError(
      "a ticket enters Approved only with a Done when",
      "done_when",
    );
}

function reviewAnswersValue(value: unknown): WorkReviewAnswer[] {
  const problem = `decisions must be 1 to ${MAX_REVIEW_DECISIONS} of { key, decision: ${WORK_REVIEW_DECISIONS.join("|")} }, one per ticket`;
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > MAX_REVIEW_DECISIONS
  )
    throw new ValidationError(problem, "decisions");
  const seen = new Set<string>();
  return value.map((raw) => {
    const key = field(raw, "key");
    const decision = WORK_REVIEW_DECISIONS.find(
      (d) => d === field(raw, "decision"),
    );
    const parsed = typeof key === "string" ? parseWorkItemKey(key) : null;
    const id = parsed ? `${parsed.team}-${parsed.number}` : "";
    if (!parsed || !decision || seen.has(id))
      throw new ValidationError(problem, "decisions");
    seen.add(id);
    return { ...parsed, decision };
  });
}

// GET /api/v1/platform/work/teams
workBoardRouter.get(
  "/platform/work/teams",
  asyncHandler(async (_req, res) => {
    res.json({ items: await listWorkTeams(), read_only: boardIsReadOnly() });
  }),
);

function queryText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// GET /api/v1/platform/work/items?team=CORE&status=to_spec,approved
//   &closed=1 (include done/canceled when no status is given) &label=a,b &assignee=Name &q=text
//   &limit=25 (per status) &cursor=<next_cursor> (one status only) — CORE-195
// → { items, next_cursor, counts }
workBoardRouter.get(
  "/platform/work/items",
  asyncHandler(async (req, res) => {
    const team = queryText(req.query.team)?.toUpperCase() ?? null;
    const explicit = queryText(req.query.status);
    let statuses: WorkStatus[] | null = explicit
      ? explicit.split(",").map(statusValue)
      : null;
    // The heading counts cover Done and Canceled even while their tickets are left out.
    let countStatuses: WorkStatus[] = statuses ?? [...WORK_STATUSES];
    if (!statuses && req.query.closed !== "1")
      statuses = WORK_STATUSES.filter((s) => !WORK_CLOSED_STATUSES.includes(s));
    if (actorOf(res).kind !== "human") {
      statuses = (statuses ?? [...WORK_STATUSES]).filter((s) => s !== "triage");
      countStatuses = countStatuses.filter((s) => s !== "triage");
    }

    let limit: number | null = null;
    if (req.query.limit !== undefined) {
      limit = Number(req.query.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 200)
        throw new ValidationError("limit must be 1-200", "limit");
    }
    const cursor = queryText(req.query.cursor);
    if (cursor) {
      if (limit === null)
        throw new ValidationError("cursor needs limit", "cursor");
      if (statuses?.length !== 1)
        throw new ValidationError("cursor needs exactly one status", "cursor");
      if (!decodeWorkCursor(cursor))
        throw new ValidationError("invalid cursor", "cursor");
    }
    const page = await listWorkItems({
      team,
      statuses,
      countStatuses,
      labels: (queryText(req.query.label) ?? "")
        .split(",")
        .map((l) => l.trim())
        .filter(Boolean),
      assignee: queryText(req.query.assignee),
      q: queryText(req.query.q),
      limit,
      cursor,
    });
    res.json({
      items: page.items.map(presentWorkItem),
      next_cursor: page.next_cursor,
      counts: page.counts,
    });
  }),
);

// POST /api/v1/platform/work/archive { days } — hide done/canceled tickets closed over `days` ago (CORE-195)
workBoardRouter.post(
  "/platform/work/archive",
  asyncHandler(async (req, res) => {
    requireHuman(res);
    const days = field(req.body, "days");
    if (typeof days !== "number" || !Number.isInteger(days) || days < 1)
      throw new ValidationError("days must be a positive whole number", "days");
    res.json({ archived: await archiveClosedWorkItems(days) });
  }),
);

// GET /api/v1/platform/work/items/CORE-12 — the item and its event trail
workBoardRouter.get(
  "/platform/work/items/:key",
  asyncHandler(async (req, res) => {
    const { team, number } = itemKey(req);
    const item = hideTriageFromMachines(
      actorOf(res),
      await getWorkItem(team, number),
      `${team}-${number}`,
    );
    const [events, attachments] = await Promise.all([
      listWorkItemEvents(item.id),
      listWorkAttachments(item.id),
    ]);
    res.json({
      item: presentWorkItem(item),
      events,
      attachments: attachments.map(publicAttachment),
    });
  }),
);

/** The 503 body for a failed draft: a code per reason, and the sentence is safe to show to platform staff. */
function draftFailure(err: AiUnavailableError): { error: string; code: string } {
  switch (err.reason) {
    case "not_configured":
      return {
        error: "The AI is not set up on this server",
        code: "AI_NOT_CONFIGURED",
      };
    case "provider_rejected":
      return {
        error: `The AI provider refused the request (HTTP ${err.providerStatus ?? "unknown"})`,
        code: "AI_PROVIDER_REJECTED",
      };
    case "unreachable":
      return {
        error: "The AI provider did not answer in time",
        code: "AI_UNREACHABLE",
      };
    case "bad_reply":
      return {
        error: "The AI answered with something that is not a ticket",
        code: "AI_BAD_REPLY",
      };
    default:
      return { error: "The AI draft is unavailable", code: "AI_UNAVAILABLE" };
  }
}

// POST /api/v1/platform/work/draft { note } — a dictated note becomes a ticket draft (CORE-588).
// Nothing is created: the admin reviews the draft in the dialog first.
workBoardRouter.post(
  "/platform/work/draft",
  asyncHandler(async (req, res) => {
    requireHuman(res);
    const note = field(req.body, "note");
    if (typeof note !== "string" || !note.trim())
      throw new ValidationError("note is required", "note");
    if (note.length > MAX_NOTE_CHARS)
      throw new ValidationError(
        `note is longer than ${MAX_NOTE_CHARS} characters`,
        "note",
      );
    try {
      const draft = await draftTicket(note.trim());
      res.json({
        ...draft,
        problem:
          `${draft.problem}\n\n> Original note: ${note.trim().replace(/\n+/g, " ").slice(0, 600)}`.trim(),
      });
    } catch (err) {
      if (err instanceof AiUnavailableError) {
        // The provider's status and message go to the server log (never the key), so "why" is findable.
        console.error(
          "work draft: AI unavailable:",
          err.reason ?? "unknown",
          err.providerStatus ?? "",
          err.providerDetail ?? err.message,
        );
        const answer = draftFailure(err);
        res.status(503).json(answer);
        return;
      }
      throw err;
    }
  }),
);

// POST /api/v1/platform/work/items — people and sessions; the agent only files CI-red tickets (CORE-731).
workBoardRouter.post(
  "/platform/work/items",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    const team =
      typeof field(req.body, "team") === "string"
        ? (field(req.body, "team") as string).toUpperCase()
        : "";
    if (!(await workTeamExists(team)))
      throw new ValidationError("unknown team", "team");
    const title = requiredTitle(field(req.body, "title"));
    const problem = hasField(req.body, "problem")
      ? optionalBody(field(req.body, "problem"), "problem")
      : null;
    const change = hasField(req.body, "change")
      ? optionalBody(field(req.body, "change"), "change")
      : null;
    const doneWhen = hasField(req.body, "done_when")
      ? optionalBody(field(req.body, "done_when"), "done_when")
      : null;
    let status: WorkStatus = hasField(req.body, "status")
      ? statusValue(field(req.body, "status"))
      : "backlog";
    let labels = hasField(req.body, "labels")
      ? labelsValue(field(req.body, "labels"))
      : [];
    if (actor.kind === "agent") {
      // CORE-731: the only ticket the agent may file is a red-CI report for the platform team. It
      // lands in Approved so the nightly worker fixes it in its next run (Łukasz, 2026-12-27) and carries
      // the label the board filters on.
      if (team !== CI_RED_TEAM)
        throw new ForbiddenError("The agent can only create CI-red tickets in " + CI_RED_TEAM);
      status = "approved";
      labels = [CI_RED_LABEL];
    }
    if (actor.kind === "session") {
      // Decision core187-r1 Q2: the session is already working on it; the label makes it filterable.
      // A side ticket for later asks for Backlog (board-upkeep-r1 P1, CORE-223).
      requireSessionTicket(problem, change, doneWhen);
      status =
        status === "backlog" && hasField(req.body, "status")
          ? "backlog"
          : "building";
      labels = [...new Set([...labels, SESSION_LABEL])];
    }
    const priority =
      actor.kind === "agent"
        ? CI_RED_PRIORITY
        : hasField(req.body, "priority")
          ? priorityValue(field(req.body, "priority"))
          : 0;
    if (status === "approved") requireReadyForApproved(priority, doneWhen);
    const item = await createWorkItem(
      {
        team,
        title,
        problem,
        change,
        done_when: doneWhen,
        status,
        priority,
        labels,
        links: hasField(req.body, "links")
          ? linksValue(field(req.body, "links"))
          : [],
        assignee: hasField(req.body, "assignee")
          ? await assigneeValue(field(req.body, "assignee"))
          : null,
        due_date: hasField(req.body, "due_date")
          ? dueDateValue(field(req.body, "due_date"))
          : null,
      },
      actor,
    );
    res.status(201).json({ item: presentWorkItem(item) });
  }),
);

function gitReportsValue(value: unknown): WorkGitReport[] {
  if (!Array.isArray(value) || value.length > MAX_GIT_REPORTS) {
    throw new ValidationError(
      `items must be a list of up to ${MAX_GIT_REPORTS}`,
      "items",
    );
  }
  return value.map((raw) => {
    const key = field(raw, "key");
    const state = field(raw, "state");
    const sha = field(raw, "sha");
    const parsed = typeof key === "string" ? parseWorkItemKey(key) : null;
    if (
      !parsed ||
      (state !== "dev" && state !== "prod") ||
      typeof sha !== "string" ||
      !GIT_SHA_RE.test(sha)
    ) {
      throw new ValidationError(
        "each item needs { key, state: dev|prod, sha }",
        "items",
      );
    }
    return { ...parsed, state, sha };
  });
}

// POST /api/v1/platform/work/git-state — where each ticket's code is (CORE-221). GitHub Actions
// reports after every push to dev and every prod deploy (infrastructure/scripts/board-git-state.mjs).
// `complete` (every ticket left out has nothing merged) and `close` (the prod smoke test passed:
// Needs Review tickets on prod move to Done unless labeled `hold`) are for the agent and people;
// that close is the one exception to "closing stays human", decided in board-statuses-r1 D2.
// `tidy: { branches: [keys with a remote branch] }` keeps Building to tickets somebody is building
// (board-upkeep-r1 P1, CORE-223); like close, not for sessions.
workBoardRouter.post(
  "/platform/work/git-state",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    const reports = gitReportsValue(field(req.body, "items"));
    const complete = field(req.body, "complete") === true;
    let close: { smoke_url: string } | null = null;
    if (hasField(req.body, "close")) {
      const url = field(field(req.body, "close"), "smoke_url");
      if (
        typeof url !== "string" ||
        !/^https:\/\/\S+$/.test(url) ||
        url.length > 500
      ) {
        throw new ValidationError("close needs { smoke_url } (https)", "close");
      }
      close = { smoke_url: url };
    }
    let tidy: { branches: { team: string; number: number }[] } | null = null;
    if (hasField(req.body, "tidy")) {
      const branches = field(field(req.body, "tidy"), "branches");
      const parsed =
        Array.isArray(branches) && branches.length <= MAX_GIT_REPORTS
          ? branches.map((key) =>
              typeof key === "string" ? parseWorkItemKey(key) : null,
            )
          : [null];
      if (parsed.some((key) => key === null))
        throw new ValidationError(
          "tidy needs { branches: [ticket keys] }",
          "tidy",
        );
      tidy = { branches: parsed.filter((key) => key !== null) };
    }
    const verify = field(req.body, "verify") === true;
    if (actor.kind === "session" && (complete || close || tidy || verify)) {
      throw new ForbiddenError(
        "A session can report a ticket's git state, not close or tidy tickets, queue verification or send a complete report",
      );
    }
    res.json(
      await applyWorkGitStates(
        reports,
        { complete, close, tidy, verify },
        actor,
      ),
    );
  }),
);

const MAX_VERIFY_RESULTS = 200;

function verifyResultsValue(raw: unknown): WorkVerifyResult[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_VERIFY_RESULTS) {
    throw new ValidationError(
      `results must be a list of at most ${MAX_VERIFY_RESULTS} { ac, test, status }`,
      "results",
    );
  }
  return raw.map((entry) => {
    const ac = field(entry, "ac");
    const test = field(entry, "test");
    const status = field(entry, "status");
    if (
      typeof ac !== "string" ||
      !ac.trim() ||
      ac.length > 500 ||
      typeof test !== "string" ||
      !test.trim() ||
      test.length > 500 ||
      (status !== "pass" && status !== "fail" && status !== "skipped")
    ) {
      throw new ValidationError(
        "each result needs { ac, test, status: pass|fail|skipped }",
        "results",
      );
    }
    return { ac: ac.trim(), test: test.trim(), status };
  });
}

const MAX_AC_ENTRIES = 50;
const MAX_TESTS_PER_AC = 20;
const AC_TEXT_MAX = 500;

function acText(value: unknown): string | null {
  return typeof value === "string" &&
    value.trim() &&
    value.length <= AC_TEXT_MAX
    ? value.trim()
    : null;
}

/** Validates an AC → tests map; a bare "file:line" string stays valid as an unknown-status test (CORE-329). */
function acMapValue(raw: unknown): WorkAcEntry[] | null {
  if (raw === null) return null;
  const bad = (): never => {
    throw new ValidationError(
      `ac_map must be at most ${MAX_AC_ENTRIES} { ac, tests: [{ name, file, status: ${AC_TEST_STATUSES.join("|")} }] }`,
      "ac_map",
    );
  };
  if (!Array.isArray(raw) || raw.length > MAX_AC_ENTRIES) return bad();
  return raw.map((entry) => {
    const ac = acText(field(entry, "ac"));
    const tests = field(entry, "tests");
    if (!ac || !Array.isArray(tests) || tests.length > MAX_TESTS_PER_AC)
      return bad();
    return {
      ac,
      tests: tests.map((t) => {
        if (typeof t === "string") {
          const s = acText(t);
          return s ? { name: s, file: s, status: "unknown" as const } : bad();
        }
        const name = acText(field(t, "name"));
        const file = acText(field(t, "file"));
        const status = field(t, "status");
        if (
          !name ||
          !file ||
          !AC_TEST_STATUSES.includes(status as AcTestStatus)
        )
          return bad();
        return { name, file, status: status as AcTestStatus };
      }),
    };
  });
}

function conflictOf(err: unknown): never {
  if (err instanceof WorkVerifyConflictError)
    throw new ConflictError(err.message);
  throw err;
}

// POST /api/v1/platform/work/items/CORE-12/verify — run the post-landing tests again (CORE-277).
// People and sessions; the agent only reports results.
workBoardRouter.post(
  "/platform/work/items/:key/verify",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    if (actor.kind === "agent")
      throw new ForbiddenError("The agent cannot start a verification");
    const { team, number } = itemKey(req);
    const key = `${team}-${number}`;
    const item = await requeueWorkVerify(team, number, actor).catch(conflictOf);
    if (!item) throw new NotFoundError("Work item", key);
    res.json({ item: presentWorkItem(item) });
  }),
);

// POST /api/v1/platform/work/items/CORE-12/verify-result { state, run_url, results } — the test run's
// outcome (board-verify.mjs in GitHub Actions). Returns the ticket to Needs Review; a fail opens a fix ticket.
workBoardRouter.post(
  "/platform/work/items/:key/verify-result",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    if (actor.kind === "session")
      throw new ForbiddenError("A session cannot report a verification result");
    const { team, number } = itemKey(req);
    const key = `${team}-${number}`;
    const state = field(req.body, "state");
    if (state !== "pass" && state !== "fail")
      throw new ValidationError("state must be pass or fail", "state");
    const runUrl = field(req.body, "run_url");
    if (
      typeof runUrl !== "string" ||
      !/^https:\/\/\S+$/.test(runUrl) ||
      runUrl.length > 500
    ) {
      throw new ValidationError("run_url must be an https URL", "run_url");
    }
    const results = verifyResultsValue(field(req.body, "results"));
    const item = await recordWorkVerifyResult(
      team,
      number,
      { state, run_url: runUrl, results },
      actor,
    ).catch(conflictOf);
    if (!item) throw new NotFoundError("Work item", key);
    res.json({ item: presentWorkItem(item) });
  }),
);

// POST /api/v1/platform/work/verify-runs/void { run_url } — takes back everything one verification
// run reported (CORE-300 D1): marks, results, the run link, and the fix tickets nobody has touched.
// For people and the agent (board-verify.mjs --void); a session cannot cancel tickets.
workBoardRouter.post(
  "/platform/work/verify-runs/void",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    if (actor.kind === "session")
      throw new ForbiddenError("A session cannot void a verification run");
    const runUrl = field(req.body, "run_url");
    if (
      typeof runUrl !== "string" ||
      !/^https:\/\/\S+$/.test(runUrl) ||
      runUrl.length > 500
    ) {
      throw new ValidationError("run_url must be an https URL", "run_url");
    }
    res.json(await voidWorkVerifyRun(runUrl, actor));
  }),
);

// POST /api/v1/platform/work/backlog-review { form, confirm?, decisions: [{ key, decision }] } — the answers
// Łukasz clicked in a backlog-review decision form (board-upkeep-r1 P3, CORE-234), applied to
// Backlog tickets only: keep | later | cancel | shipped (closes only what git sees on prod).
// For people and sessions; a session carries his answers, it does not decide, and its cancels
// apply only with `confirm`, the id of a second form that repeated them (D1). Not for the agent.
workBoardRouter.post(
  "/platform/work/backlog-review",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    if (actor.kind === "agent")
      throw new ForbiddenError("The agent cannot apply a backlog review");
    const form = field(req.body, "form");
    if (typeof form !== "string" || !REVIEW_FORM_RE.test(form)) {
      throw new ValidationError(
        "form is the id of the decision form the answers came from",
        "form",
      );
    }
    const confirm = field(req.body, "confirm");
    if (
      confirm !== undefined &&
      (typeof confirm !== "string" ||
        !REVIEW_FORM_RE.test(confirm) ||
        confirm === form)
    ) {
      throw new ValidationError(
        "confirm is the id of the second form that repeated the cancels",
        "confirm",
      );
    }
    res.json(
      await applyBacklogReview(
        form,
        reviewAnswersValue(field(req.body, "decisions")),
        actor,
        confirm,
      ),
    );
  }),
);

// PATCH /api/v1/platform/work/items/CORE-12
workBoardRouter.patch(
  "/platform/work/items/:key",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    const { team, number } = itemKey(req);
    const body = req.body as Record<string, unknown>;
    if (actor.kind !== "human") {
      const forbidden = Object.keys(body).filter((k) => !AGENT_FIELDS.has(k));
      if (forbidden.length)
        throw new ForbiddenError(
          `The ${actor.kind} cannot change ${forbidden.join(", ")}`,
        );
    }

    const patch: WorkItemRowPatch = {};
    if (hasField(body, "title")) patch.title = requiredTitle(body.title);
    if (hasField(body, "problem"))
      patch.problem = optionalBody(body.problem, "problem");
    if (hasField(body, "change"))
      patch.change = optionalBody(body.change, "change");
    if (hasField(body, "done_when"))
      patch.done_when = optionalBody(body.done_when, "done_when");
    if (hasField(body, "priority"))
      patch.priority = priorityValue(body.priority);
    if (hasField(body, "labels")) patch.labels = labelsValue(body.labels);
    if (hasField(body, "assignee"))
      patch.assignee = await assigneeValue(body.assignee);
    if (hasField(body, "due_date"))
      patch.due_date = dueDateValue(body.due_date);
    if (hasField(body, "branch")) {
      if (
        body.branch !== null &&
        (typeof body.branch !== "string" ||
          !/^[\w./-]{1,200}$/.test(body.branch))
      ) {
        throw new ValidationError("branch must be a git branch name", "branch");
      }
      patch.branch = body.branch as string | null;
    }
    if (hasField(body, "before_after")) {
      const text =
        typeof body.before_after === "string" ? body.before_after.trim() : "";
      if (!text || text.length > BEFORE_AFTER_MAX) {
        throw new ValidationError(
          `before_after must be 1 to ${BEFORE_AFTER_MAX} characters of text`,
          "before_after",
        );
      }
      patch.before_after = text;
    }
    if (hasField(body, "ac_map")) patch.ac_map = acMapValue(body.ac_map);
    if (hasField(body, "status")) patch.status = statusValue(body.status);
    if (hasField(body, "add_links"))
      patch.add_links = linksValue(body.add_links);
    if (hasField(body, "remove_links")) {
      if (
        !Array.isArray(body.remove_links) ||
        body.remove_links.some((u) => typeof u !== "string")
      ) {
        throw new ValidationError(
          "remove_links must be a list of URLs",
          "remove_links",
        );
      }
      patch.remove_links = body.remove_links as string[];
    }

    const key = `${team}-${number}`;
    const item = await updateWorkItem(
      team,
      number,
      patch,
      actor,
      async (current, client) => {
        if (actor.kind !== "human") hideTriageFromMachines(actor, current, key);
        // CORE-388: a session marks what only the merge and verify are still missing.
        if (
          body.ready_to_close === true &&
          current.status === "needs_review" &&
          !current.labels.includes(READY_LABEL)
        ) {
          patch.labels = [...(patch.labels ?? current.labels), READY_LABEL];
        }
        if (patch.status === undefined || patch.status === current.status)
          return;
        const marked = current.labels.includes(READY_LABEL);
        if (
          actor.kind !== "human" &&
          patch.status === "done" &&
          current.status === "needs_review" &&
          (actor.kind === "session" || marked)
        ) {
          patch.status_note = requireDoneEvidence(body, current);
        } else if (
          actor.kind === "agent" &&
          marked &&
          current.status === "done" &&
          patch.status === "needs_review"
        ) {
          // A red verify reopens what the agent closed; nothing else leaves Done.
        } else if (actor.kind !== "human") {
          const pick =
            actor.kind === "session" &&
            current.status === "backlog" &&
            patch.status === "approved";
          const allowed =
            actor.kind === "agent"
              ? AGENT_MOVES[current.status]?.includes(patch.status)
              : pick ||
                (SESSION_TARGETS.includes(patch.status) &&
                  !SESSION_CLOSED.includes(current.status));
          if (
            !allowed ||
            current.status === "verifying" ||
            patch.status === "verifying"
          ) {
            throw new ForbiddenError(
              `The ${actor.kind} cannot move ${current.status} to ${patch.status}`,
            );
          }
          if (patch.status === "needs_review") {
            // Every task ships the full Artifact (CORE-278); the card's before_after text is an
            // addition to the page, never a replacement for it.
            const links = [...current.links, ...(patch.add_links ?? [])];
            if (
              !links.some((l) => l.kind === "artifact") ||
              !links.some((l) => l.kind === "ci")
            ) {
              throw new ValidationError(
                "Needs Review needs an artifact link and a ci (test run) link",
                "add_links",
              );
            }
          }
        }
        // The worker giving a build back returns a ticket that already passed the rule.
        if (patch.status === "approved" && current.status !== "building") {
          requireReadyForApproved(
            patch.priority ?? current.priority,
            patch.done_when !== undefined ? patch.done_when : current.done_when,
          );
        }
        if (
          actor.kind === "session" &&
          patch.status === "approved" &&
          (await countSessionApprovals(client)) >= SESSION_APPROVED_PER_WEEK
        ) {
          throw new ForbiddenError(
            `Sessions already moved ${SESSION_APPROVED_PER_WEEK} tickets to Approved in the last 7 days; a person moves the next one`,
          );
        }
      },
    );
    if (!item) throw new NotFoundError("Work item", key);
    res.json({ item: presentWorkItem(item) });
  }),
);

// POST /api/v1/platform/work/items/CORE-12/comments { body }
workBoardRouter.post(
  "/platform/work/items/:key/comments",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    const { team, number } = itemKey(req);
    const text =
      typeof field(req.body, "body") === "string"
        ? (field(req.body, "body") as string).trim()
        : "";
    if (!text) throw new ValidationError("body is required", "body");
    if (text.length > MAX_COMMENT)
      throw new ValidationError(
        `body is longer than ${MAX_COMMENT} characters`,
        "body",
      );
    const key = `${team}-${number}`;
    const event = await addWorkItemComment(
      team,
      number,
      text,
      actor,
      (current) => hideTriageFromMachines(actor, current, key),
    );
    if (!event) throw new NotFoundError("Work item", key);
    res.status(201).json({ event });
  }),
);

// GET /api/v1/platform/work/labels — the label catalog (CORE-219), by name
workBoardRouter.get(
  "/platform/work/labels",
  asyncHandler(async (_req, res) => {
    res.json({ items: await listWorkLabels() });
  }),
);

// PATCH /api/v1/platform/work/labels/:id { name?, color? } — people only; a rename reaches every item
workBoardRouter.patch(
  "/platform/work/labels/:id",
  asyncHandler(async (req, res) => {
    const actor = requireHuman(res);
    const id = routeParam(req, "id") ?? "";
    const patch: { name?: string; color?: WorkLabelColor } = {};
    if (hasField(req.body, "name")) {
      const name =
        typeof field(req.body, "name") === "string"
          ? (field(req.body, "name") as string).trim()
          : "";
      if (!name || name.length > MAX_LABEL)
        throw new ValidationError(
          `name must be 1-${MAX_LABEL} characters`,
          "name",
        );
      if (name.toLowerCase() === SESSION_LABEL)
        throw new ValidationError(
          `name "${SESSION_LABEL}" is reserved for session tickets`,
          "name",
        );
      patch.name = name;
    }
    if (hasField(req.body, "color")) {
      const color = field(req.body, "color");
      if (
        typeof color !== "string" ||
        !(WORK_LABEL_COLORS as readonly string[]).includes(color)
      ) {
        throw new ValidationError(
          `color must be one of ${WORK_LABEL_COLORS.join(", ")}`,
          "color",
        );
      }
      patch.color = color as WorkLabelColor;
    }
    const item = UUID_RE.test(id)
      ? await updateWorkLabel(id, patch, actor)
      : null;
    if (!item) throw new NotFoundError("Label", id);
    if (item === "duplicate")
      throw new ValidationError(
        "name is already used by another label",
        "name",
      );
    res.json({ item });
  }),
);

// GET /api/v1/platform/work/people — who an item can be assigned to
workBoardRouter.get(
  "/platform/work/people",
  asyncHandler(async (_req, res) => {
    res.json({ items: await listWorkPeople() });
  }),
);

/** A recording's declared metadata, checked before a signed upload URL or a row is issued (CORE-590). */
function videoInput(body: unknown): { filename: string; mime_type: string; size_bytes: number } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.filename !== "string" || !b.filename.trim()) throw new ValidationError("filename is required", "filename");
  if (typeof b.mime_type !== "string" || !VIDEO_MIME_RE.test(b.mime_type)) {
    throw new ValidationError("only video files can be sent this way", "mime_type");
  }
  const size = b.size_bytes;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > WORK_VIDEO_MAX_BYTES) {
    throw new ValidationError("recording must be 1 byte to 100 MB", "size_bytes");
  }
  return { filename: b.filename, mime_type: b.mime_type, size_bytes: size };
}

/** Uploads the file and records it; undoes the upload when the row cannot be written. */
async function storeAttachment(
  itemId: string,
  file: Express.Multer.File,
  eventId: string | null,
  actor: WorkActor,
  kind: "file" | "frame" = "file",
  parentId: string | null = null,
): Promise<WorkAttachmentRow> {
  const filename = sanitiseFilename(file.originalname);
  const path = `work-board/${itemId}/${randomUUID()}-${filename}`;
  await uploadPartnerDocument(path, new Uint8Array(file.buffer), file.mimetype);
  // The path holds the uploader's file name, so it stays out of the log line (CodeQL log-injection).
  const cleanup = () =>
    deletePartnerDocument(path).catch((err: unknown) =>
      console.error("work attachment cleanup failed, item:", itemId, err),
    );
  let row: WorkAttachmentRow | null;
  try {
    row = await insertWorkAttachment(
      {
        item_id: itemId,
        event_id: eventId,
        path,
        filename,
        mime_type: file.mimetype,
        size_bytes: file.size,
        kind,
        parent_id: parentId,
      },
      actor,
    );
  } catch (err) {
    await cleanup();
    throw err;
  }
  if (!row) {
    await cleanup();
    throw new ValidationError("comment or recording not found on this item", "comment");
  }
  return row;
}

// POST /api/v1/platform/work/items/CORE-12/attachments (multipart: file, optional comment = its event id)
workBoardRouter.post(
  "/platform/work/items/:key/attachments",
  parseFile,
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    const { team, number } = itemKey(req);
    const item = hideTriageFromMachines(
      actor,
      await getWorkItem(team, number),
      `${team}-${number}`,
    );
    const file = req.file;
    if (!file) throw new ValidationError("file is required", "file");
    if (
      !ATTACHMENT_MIME_RE.test(file.mimetype) &&
      file.mimetype !== "application/pdf"
    ) {
      throw new ValidationError(
        "only images and PDF files can be attached",
        "file",
      );
    }
    const comment = field(req.body, "comment");
    if (
      comment !== undefined &&
      comment !== "" &&
      (typeof comment !== "string" || !/^\d{1,18}$/.test(comment))
    ) {
      throw new ValidationError("comment must be a comment id", "comment");
    }
    const eventId = typeof comment === "string" && comment ? comment : null;
    // A still cut from a recording: it points at its video and outlives it (CORE-590, D3).
    const parent = field(req.body, "parent");
    if (parent !== undefined && parent !== "" && (typeof parent !== "string" || !UUID_RE.test(parent))) {
      throw new ValidationError("parent must be an attachment id", "parent");
    }
    const parentId = typeof parent === "string" && parent ? parent : null;
    if (parentId && !ATTACHMENT_MIME_RE.test(file.mimetype)) {
      throw new ValidationError("a frame must be an image", "file");
    }
    const row = await storeAttachment(item.id, file, eventId, actor, parentId ? "frame" : "file", parentId);
    res.status(201).json({ attachment: publicAttachment(row) });
  }),
);

// POST /api/v1/platform/work/items/CORE-12/attachments/video-upload { filename, mime_type, size_bytes }
// Recordings go straight to the private bucket: Cloud Run caps a request at 32 MiB (CORE-590).
workBoardRouter.post(
  "/platform/work/items/:key/attachments/video-upload",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    const { team, number } = itemKey(req);
    const item = hideTriageFromMachines(actor, await getWorkItem(team, number), `${team}-${number}`);
    const { filename, mime_type, size_bytes } = videoInput(req.body);
    const path = `work-board/${item.id}/${randomUUID()}-${sanitiseFilename(filename)}`;
    const target = await createPartnerDocumentUploadUrl(path);
    res.status(201).json({ path: target.path, upload_url: target.signedUrl, mime_type, size_bytes });
  }),
);

// POST /api/v1/platform/work/items/CORE-12/attachments/video { path, filename, mime_type, size_bytes, comment? }
// Records a recording after the browser uploaded it; the stored size must match.
workBoardRouter.post(
  "/platform/work/items/:key/attachments/video",
  asyncHandler(async (req, res) => {
    const actor = actorOf(res);
    const { team, number } = itemKey(req);
    const item = hideTriageFromMachines(actor, await getWorkItem(team, number), `${team}-${number}`);
    const { filename, mime_type, size_bytes } = videoInput(req.body);
    const path = (req.body as { path?: unknown }).path;
    if (typeof path !== "string" || !path.startsWith(`work-board/${item.id}/`) || path.includes("..")) {
      throw new ValidationError("path is not one this item issued", "path");
    }
    // A path is recorded once: re-registering an image or PDF as a video would let the retention job delete it.
    if (await workAttachmentPathTaken(path)) throw new ValidationError("path is already recorded", "path");
    const stored = await statPartnerDocument(path);
    if (!stored) throw new ValidationError("the recording was not uploaded", "path");
    if (stored.size > WORK_VIDEO_MAX_BYTES) {
      await deletePartnerDocument(path).catch((err: unknown) => console.error("work video cleanup failed, item:", item.id, err));
      throw new ValidationError("recording is larger than 100 MB", "size_bytes");
    }
    const row = await insertWorkAttachment(
      { item_id: item.id, event_id: null, path, filename: sanitiseFilename(filename), mime_type, size_bytes: stored.size || size_bytes, kind: "video" },
      actor,
    );
    if (!row) throw new ValidationError("could not record the recording", "path");
    res.status(201).json({ attachment: publicAttachment(row) });
  }),
);

// GET /api/v1/platform/work/items/CORE-12/attachments/:id — a short-lived signed URL
workBoardRouter.get(
  "/platform/work/items/:key/attachments/:id",
  asyncHandler(async (req, res) => {
    const { team, number } = itemKey(req);
    const item = hideTriageFromMachines(
      actorOf(res),
      await getWorkItem(team, number),
      `${team}-${number}`,
    );
    const id = routeParam(req, "id") ?? "";
    const row = UUID_RE.test(id) ? await getWorkAttachment(item.id, id) : null;
    if (!row) throw new NotFoundError("Attachment", id);
    res.json({
      url: await getPartnerDocumentSignedUrl(row.path, ATTACHMENT_URL_SECONDS),
      expires_in: ATTACHMENT_URL_SECONDS,
    });
  }),
);

// DELETE /api/v1/platform/work/items/CORE-12/attachments/:id — people only
workBoardRouter.delete(
  "/platform/work/items/:key/attachments/:id",
  asyncHandler(async (req, res) => {
    const actor = requireHuman(res);
    const { team, number } = itemKey(req);
    const item = await getWorkItem(team, number);
    if (!item) throw new NotFoundError("Work item", `${team}-${number}`);
    const id = routeParam(req, "id") ?? "";
    const row = UUID_RE.test(id)
      ? await deleteWorkAttachment(item.id, id, actor)
      : null;
    if (!row) throw new NotFoundError("Attachment", id);
    // The row is gone either way; an object left behind in storage is logged for us, not shown.
    await deletePartnerDocument(row.path).catch((err: unknown) =>
      console.error(`work attachment ${row.path}: delete failed:`, err),
    );
    res.status(204).end();
  }),
);

// GET /api/v1/platform/work/session-tokens — never carries a token, only who and when.
workBoardRouter.get(
  "/platform/work/session-tokens",
  asyncHandler(async (_req, res) => {
    requireHuman(res);
    res.json({ items: await listSessionTokens() });
  }),
);

// POST /api/v1/platform/work/session-tokens { name } — the plaintext is in this answer only.
workBoardRouter.post(
  "/platform/work/session-tokens",
  asyncHandler(async (req, res) => {
    const actor = requireHuman(res);
    const name =
      typeof field(req.body, "name") === "string"
        ? (field(req.body, "name") as string).trim()
        : "";
    if (!name || name.length > 60)
      throw new ValidationError(
        "name is required (up to 60 characters)",
        "name",
      );
    const rawScope = field(req.body, "scope");
    if (rawScope !== undefined && rawScope !== "session" && rawScope !== "capture") {
      throw new ValidationError("scope must be session or capture", "scope");
    }
    const scope = rawScope === "capture" ? "capture" : "session";
    const token = `${scope === "capture" ? "nbc" : "nbs"}_${randomBytes(32).toString("base64url")}`;
    const item = await insertSessionToken(
      name,
      sha256Hex(token),
      actor.name,
      platformAuditActor(req, actor.name),
      scope,
    );
    res.status(201).json({ item, token });
  }),
);

// DELETE /api/v1/platform/work/session-tokens/:id
workBoardRouter.delete(
  "/platform/work/session-tokens/:id",
  asyncHandler(async (req, res) => {
    const actor = requireHuman(res);
    const id = routeParam(req, "id") ?? "";
    if (
      !/^[0-9a-f-]{36}$/i.test(id) ||
      !(await revokeSessionToken(id, platformAuditActor(req, actor.name)))
    ) {
      throw new NotFoundError("Session token", id);
    }
    res.status(204).end();
  }),
);

// POST /api/v1/platform/work/error-reports (CORE-350 D2)
// A server that is not the board's home (dev) forwards its error tickets here. Agent token only.
workBoardRouter.post(
  "/platform/work/error-reports",
  asyncHandler(async (req, res) => {
    if (actorOf(res).kind !== "agent") throw new ForbiddenError("Only the agent token can report errors");
    const body = (req.body ?? {}) as { row?: Partial<DiagnosticInsert>; hash?: unknown };
    const row = body.row;
    if (!row || typeof row.message !== "string" || typeof row.level !== "string") {
      throw new ValidationError("row.message and row.level are required");
    }
    if (typeof body.hash !== "string" || body.hash.length === 0) throw new ValidationError("hash is required");
    await syncErrorTicket(row as DiagnosticInsert, { id: "remote", isNew: false, hash: body.hash });
    res.status(202).json({ ok: true });
  }),
);

const CAPTURE_TOKEN_HEADER = "x-capture-token";
const CAPTURE_LABEL = "phone";
const CAPTURE_TITLE_MAX = 120;

/**
 * POST /api/v1/work-capture (CORE-589): the Apple Shortcut's one door. Multipart or JSON: `text`
 * (required unless an image comes along), optional `team` (default CORE) and `file` (image or PDF).
 * A capture token (`X-Capture-Token`) opens only this route: it creates one Backlog ticket labeled
 * `phone` and attaches the file. It lives outside /platform/work so no other board route sees it.
 */
workBoardRouter.post(
  "/work-capture",
  workCaptureLimiter,
  // The token is checked before the body is buffered, so a caller without one costs no memory.
  asyncHandler(async (req, res, next) => {
    const token = req.header(CAPTURE_TOKEN_HEADER);
    const row = token ? await touchSessionToken(sha256Hex(token), "capture") : null;
    if (!row) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    res.locals.captureTokenName = row.name;
    next();
  }),
  parseFile,
  asyncHandler(async (req, res) => {
    if (boardIsReadOnly()) {
      res.status(503).json({
        error: "The work board is frozen on this server; it moved to prod.",
        code: "WORK_BOARD_READ_ONLY",
      });
      return;
    }
    const actor = { name: `capture:${String(res.locals.captureTokenName)}`, kind: "session" } satisfies WorkActor;
    const rawText = field(req.body, "text");
    const text = typeof rawText === "string" ? rawText.trim() : "";
    const file = req.file;
    if (!text && !file) throw new ValidationError("text or a file is required", "text");
    if (
      file &&
      !ATTACHMENT_MIME_RE.test(file.mimetype) &&
      file.mimetype !== "application/pdf"
    ) {
      throw new ValidationError("only images and PDF files can be attached", "file");
    }
    const rawTeam = field(req.body, "team");
    const team = typeof rawTeam === "string" && rawTeam.trim() ? rawTeam.trim().toUpperCase() : "CORE";
    if (!(await workTeamExists(team))) throw new ValidationError("unknown team", "team");
    const firstLine = text.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    const title = (firstLine || "Screenshot from phone").slice(0, CAPTURE_TITLE_MAX);
    const item = await createWorkItem(
      {
        team,
        title,
        problem: text ? optionalBody(text, "text") : null,
        status: "backlog",
        labels: [CAPTURE_LABEL],
      },
      actor,
    );
    let attached = false;
    if (file) {
      try {
        await storeAttachment(item.id, file, null, actor);
        attached = true;
      } catch (err) {
        console.error("work capture attachment failed, item:", item.id, err);
      }
    }
    const presented = presentWorkItem(item);
    if (file && !attached) {
      // The ticket exists but the screenshot did not make it: say so, so the Shortcut shows an error.
      res.status(502).json({ error: "Ticket created but the file could not be saved", key: presented.key, attached: false });
      return;
    }
    res.status(201).json({ key: presented.key, attached: file ? attached : null });
  }),
);
