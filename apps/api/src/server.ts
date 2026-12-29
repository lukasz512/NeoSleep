import express, { type Express } from "express";
import helmet from "helmet";
import cors from "cors";
import { REQUEST_ID_HEADER, requestIdMiddleware } from "./middleware/requestId.js";
import { requestContextMiddleware } from "./context/requestContext.js";
import { FRONTEND_URLS, PUBLIC_BOOKING_ORIGINS } from "./env.js";
import { authRouter } from "./auth.js";
import { leadsRouter } from "./routes/leads.js";
import { practitionerRouter } from "./routes/practitioner.js";
import { organizationRouter } from "./routes/organization.js";
import { presentationRouter } from "./routes/presentation.js";
import { diagnosticsRouter } from "./routes/diagnostics.js";
import { kpiRouter } from "./routes/kpi.js";
import { encounterRouter } from "./routes/encounter.js";
import { calendarRouter } from "./routes/calendar.js";
import { configRouter } from "./routes/config.js";
import { lookupRouter } from "./routes/lookup.js";
import { websiteContactRouter } from "./routes/website-contact.js";
import { bookingRouter } from "./routes/booking.js";
import { publicRouter } from "./routes/public.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { patientRouter } from "./routes/patient.js";
import patientAppRouter from "./routes/patientApp.js";
import { pushRouter } from "./routes/push.js";
import { usersRouter } from "./routes/users.js";
import { documentContentRouter } from "./routes/documentContent.js";
import { inviteRouter } from "./routes/invite.js";
import { signatureHandoffRouter } from "./routes/signatureHandoff.js";
import { notificationRouter } from "./routes/notification.js";
import { orthoapneaResourcesRouter } from "./routes/partners/orthoapnea-resources.js";
import { resourceDocumentsRouter } from "./routes/resourceDocuments.js";
import { libraryRouter } from "./routes/library.js";
import { orthoapneaStatusRouter } from "./routes/partners/orthoapnea-status.js";
import { orthoapneaTreatmentsRouter } from "./routes/partners/orthoapnea-treatments.js";
import { deviceOrdersRouter } from "./routes/deviceOrders.js";
import { noteRouter } from "./routes/note.js";
import { sleepStudyRouter } from "./routes/sleepStudy.js";
import { appointmentRouter } from "./routes/appointment.js";
import { appointmentRequestRouter } from "./routes/appointmentRequest.js";
import { internalJobsRouter } from "./routes/internalJobs.js";
import { treatmentPlanRouter } from "./routes/treatmentPlan.js";
import { territoryRouter } from "./routes/territory.js";
import { doctorPanelRouter } from "./routes/doctorPanel.js";
import { doctorsSummaryRouter } from "./routes/doctorsSummary.js";
import { problemReportRouter } from "./routes/problemReport.js";
import { eventsRouter } from "./routes/events.js";
import { workBoardRouter } from "./routes/workBoard.js";
import { aiRouter } from "./routes/ai.js";
import { searchRouter } from "./routes/search.js";
import { documentInboxRouter } from "./routes/documentInbox.js";
import { voiceRouter } from "./routes/voice.js";
import { runMigrations, getDb, seedMxDeckForTenants } from "./db.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { apiLimiter, smokePdfLimiter } from "./middleware/rateLimiter.js";
import { supportAllowlist } from "./middleware/supportAllowlist.js";
import { passwordChangeGate } from "./middleware/passwordChangeGate.js";
import { renderHtmlToPdf } from "./services/documentRenderer.js";

// Allow multiple origins (e.g. localhost + LAN IP for phone testing): set FRONTEND_URL="http://localhost:5173,http://192.168.1.x:5173"
const corsOrigins = FRONTEND_URLS;

/** In dev, allow localhost, LAN IPs (192.168, 10.x), and link-local (169.254.x.x) on Vite ports. */
const DEV_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|169\.254\.\d+\.\d+):(\d+)$/;
const VITE_PORTS = ["5173", "5174", "5175", "5176"];

function corsOrigin(origin: string | undefined, cb: (err: Error | null, allow?: boolean | string) => void) {
  if (!origin) {
    cb(null, corsOrigins[0] ?? "http://localhost:5173");
    return;
  }
  if (corsOrigins.includes(origin)) {
    cb(null, origin);
    return;
  }
  if (process.env.NODE_ENV !== "production") {
    const m = origin.match(DEV_ORIGIN_REGEX);
    if (m && VITE_PORTS.includes(m[2])) {
      cb(null, origin);
      return;
    }
  }
  cb(null, false);
}

export const app: Express = express();

// Registered before any other middleware (rate limiter, CORS, auth) so the host's
// health checker never gets rate-limited or blocked by an unrelated dependency —
// a 429/5xx here makes it think the whole instance is down.
// `commit` is the git SHA this instance was built from — GIT_COMMIT on Cloud Run
// (baked into the image by deploy-api.yml), null locally. The post-deploy smoke test
// (.github/workflows/post-deploy-smoke.yml) polls it to know when the pushed
// commit is actually live.
app.get("/health", (_req, res) =>
  res.json({ ok: true, commit: process.env.GIT_COMMIT || null })
);

// Cloud Run's front end (like any reverse-proxy host) sits in front of this process and sets
// X-Forwarded-For / X-Forwarded-Proto. Without this, express-rate-limit
// refuses to trust X-Forwarded-For (ERR_ERL_UNEXPECTED_X_FORWARDED_FOR).
app.set("trust proxy", 1);

// Renders one fixed, data-free PDF through the same Chromium path as real
// documents — the most fragile piece on the host (bundled Chromium + system
// libraries), which /health alone can't vouch for. Used by the post-deploy
// smoke test; tightly rate-limited because every call launches a render.
// Loads Poppins from Google Fonts exactly like packages/documents/templates do:
// that HTTPS fetch is what pulls in Chromium's network stack (NSS, libsqlite3)
// — a missing system library there crashes real documents but not a page
// with no web font. The accented glyphs pull a second font subset.
const SMOKE_PDF_HTML =
  '<!doctype html><html><head><meta charset="UTF-8">' +
  '<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet">' +
  "<style>body{font-family:'Poppins',sans-serif}</style></head>" +
  "<body><h1>Smoke test</h1><p>Render check, accented glyphs: é ñ ó ł ź</p></body></html>";
app.get("/health/pdf", smokePdfLimiter, async (_req, res) => {
  const started = Date.now();
  try {
    const pdf = await renderHtmlToPdf(SMOKE_PDF_HTML);
    const isPdf = Buffer.from(pdf.subarray(0, 5)).toString("latin1") === "%PDF-";
    res.status(isPdf ? 200 : 503).json({ ok: isPdf, bytes: pdf.length, ms: Date.now() - started });
  } catch (err) {
    res.status(503).json({ ok: false, error: (err as Error)?.message?.split("\n")[0] ?? "render failed" });
  }
});

app.use(requestIdMiddleware);
// Security headers: HSTS, X-Frame-Options, X-Content-Type-Options, CSP, etc.
// CSP allows same-origin only; relax specific directives per environment if needed.
app.use(
  helmet({
    contentSecurityPolicy: process.env.NODE_ENV === "production",
    crossOriginEmbedderPolicy: false, // disabled — API is consumed by a separate frontend origin
  })
);
const corsOptions = {
  origin: corsOrigin,
  credentials: true,
  // Lets the frontends read the correlation id off error responses and send it
  // with their diagnostics report (NEO-81) — without this a cross-origin fetch
  // can't see the header at all.
  exposedHeaders: [REQUEST_ID_HEADER],
};
// CORE-627: the neoCRM page on alfredjan.com books a demo through the public booking routes.
// Only those routes accept that origin, and without credentials: nothing else is opened to it.
app.use(
  cors((req, cb) => {
    const origin = req.headers.origin;
    if (/^\/api\/v1\/booking\/(slots|book)(\?|$)/.test(req.url ?? "") && origin && PUBLIC_BOOKING_ORIGINS.includes(origin)) {
      cb(null, { origin, credentials: false, exposedHeaders: [REQUEST_ID_HEADER] });
      return;
    }
    cb(null, corsOptions);
  })
);
// The patient QR submit carries a drawn signature (PNG data URL, ≤ ~400 KB,
// validated in commands/questionnaireRequest.ts) — its own larger parser,
// mounted first; body-parser then skips the already-parsed body below.
app.use("/api/v1/public/questionnaire/submit", express.json({ limit: "600kb" }));
// Same for the partner agreement: a phone signature (CORE-166) is far bigger
// than a mouse one, and accept carries whichever the doctor used.
app.use("/api/v1/public/signature-handoff/sign", express.json({ limit: "600kb" }));
app.use("/api/v1/invite/accept", express.json({ limit: "600kb" }));
// Printing the Historia clínica can carry the doctor's drawn signature too (NEO-255).
app.use("/api/v1/patient/:id/checklist/:key/print", express.json({ limit: "600kb" }));
// ...and so does emailing it to the patient, signed (NEO-258).
app.use("/api/v1/patient/:id/historia-clinica/email", express.json({ limit: "600kb" }));
// The early "opened" ping sends its token as text/plain (no CORS preflight, NEO-123).
app.use("/api/v1/public/questionnaire/opened", express.text({ type: "text/plain", limit: "1kb" }));
// Resend signs the exact bytes it sends — keep the raw body for that one path (NEO-190).
app.use("/api/v1/webhooks/resend", express.raw({ type: "*/*", limit: "256kb" }));
// One git report lists every ticket a commit ever cited, ~80 bytes each (CORE-221).
app.use("/api/v1/platform/work/git-state", express.json({ limit: "600kb" }));
app.use("/api/v1/presentation-deck", express.json({ limit: "9mb" }));
app.use("/api/v1/presentation/:id/deck", express.json({ limit: "9mb" }));
app.use(express.json({ limit: "50kb" }));
// Express 5 (body-parser 2) leaves req.body undefined when nothing was parsed — a
// GET, a bodiless POST/DELETE, or a non-JSON content type. Express 4 always set {}.
// Route handlers destructure `req.body as {...}` directly, so restore the Express 4
// default here instead of crashing into a 500 on every bodiless request. Multer
// routes still replace this with their own parsed multipart body.
app.use((req, _res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});
// After the body parsers, so audit rows written anywhere in the handler (also
// after the response) know the request id, IP, user agent and actor country.
app.use(requestContextMiddleware);
app.use(apiLimiter);

// Every /api/v1 response is per-request-credential (keyed off the Authorization bearer
// token, not the URL). Without this, a browser's heuristic HTTP cache or an intermediate
// proxy (common on managed/shared rep phones) can serve a previously cached response — e.g.
// a stale GET /auth/session body from a prior user's token on the same device — to a
// different, correctly logged-in user. "Vary: Authorization" is defense-in-depth for any
// cache that does respect Vary.
app.use("/api/v1", (_req, res, next) => {
  res.set("Cache-Control", "no-store, private");
  res.set("Vary", "Authorization");
  next();
});

// CORE-197: NeoCRM support reaches only its allowlisted routes, whatever each router's own guard says.
app.use("/api/v1", passwordChangeGate);
app.use("/api/v1", supportAllowlist);

// All API routes are versioned under /api/v1 — auth router registers /auth/* paths separately
app.use("/api/v1", authRouter);
app.use("/api/v1", leadsRouter);
app.use("/api/v1", practitionerRouter);
app.use("/api/v1", organizationRouter);
app.use("/api/v1", presentationRouter);
app.use("/api/v1", diagnosticsRouter);
app.use("/api/v1", kpiRouter);
app.use("/api/v1", encounterRouter);
app.use("/api/v1", calendarRouter);
app.use("/api/v1", configRouter);
app.use("/api/v1", lookupRouter);
app.use("/api/v1", websiteContactRouter);
app.use("/api/v1", bookingRouter);
app.use("/api/v1", publicRouter);
app.use("/api/v1", webhooksRouter);
app.use("/api/v1", patientRouter);
app.use("/api/v1", patientAppRouter);
app.use("/api/v1", pushRouter);
app.use("/api/v1", usersRouter);
app.use("/api/v1", documentContentRouter);
app.use("/api/v1", inviteRouter);
app.use("/api/v1", signatureHandoffRouter);
app.use("/api/v1", notificationRouter);
app.use("/api/v1", orthoapneaResourcesRouter);
app.use("/api/v1", resourceDocumentsRouter);
app.use("/api/v1", libraryRouter);
app.use("/api/v1", orthoapneaStatusRouter);
app.use("/api/v1", orthoapneaTreatmentsRouter);
app.use("/api/v1", deviceOrdersRouter);
app.use("/api/v1", noteRouter);
app.use("/api/v1", sleepStudyRouter);
app.use("/api/v1", appointmentRouter);
app.use("/api/v1", appointmentRequestRouter);
app.use("/api/v1", internalJobsRouter);
app.use("/api/v1", treatmentPlanRouter);
app.use("/api/v1", territoryRouter);
app.use("/api/v1", doctorPanelRouter);
app.use("/api/v1", doctorsSummaryRouter);
app.use("/api/v1", problemReportRouter);
app.use("/api/v1", eventsRouter);
app.use("/api/v1", workBoardRouter);
app.use("/api/v1", aiRouter);
app.use("/api/v1", searchRouter);
app.use("/api/v1", documentInboxRouter);
app.use("/api/v1", voiceRouter);

app.use(errorHandler);

let server: ReturnType<typeof app.listen> | null = null;

// =============================================================================
// GLOBAL PROCESS ERROR HANDLERS
// These are the top-level safety net for the entire Node.js process.
//
// unhandledRejection: fires when a Promise rejects and nobody .catch()es it.
//   Example: a background async function that throws after an await.
//   Without this handler Node 15+ exits the process with code 1 immediately.
//
// uncaughtException: fires for synchronous throws that escape all try/catch blocks.
//   This is a last resort — the process is in an unknown state. We log, then
//   exit so the process manager (systemd, Docker) restarts cleanly.
//
// Both write to stderr and should eventually write to platform.errors.
// =============================================================================
process.on("unhandledRejection", (reason, promise) => {
  console.error("[process] unhandledRejection at:", promise, "reason:", reason);
  // Do NOT exit here — unhandledRejection is often recoverable (e.g. a failed
  // background audit write). The request that caused it has already responded.
});

process.on("uncaughtException", (err) => {
  console.error("[process] uncaughtException — process will exit:", err);
  // Attempt a graceful server close so in-flight requests finish.
  server?.close(() => process.exit(1));
  // Force exit after 5s if graceful close hangs.
  setTimeout(() => process.exit(1), 5_000).unref();
});

if (typeof process.env.VITEST === "undefined") {
  const port = parseInt(process.env.PORT ?? "3000", 10);

  /**
   * Supabase's pooler can be cold (idle project waking up) on the first connection of the day,
   * which sometimes takes longer to respond than a plain connection timeout allows. Retrying a
   * couple of times with backoff avoids crashing the whole dev/prod boot over a transient wake-up
   * delay — a real outage still surfaces, just after these attempts are exhausted.
   */
  async function runMigrationsWithRetry(attempts = 3, delayMs = 3_000): Promise<void> {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await runMigrations();
        return;
      } catch (err) {
        if (attempt === attempts) throw err;
        console.warn(
          `[neocrm-api] DB connection attempt ${attempt}/${attempts} failed, retrying in ${delayMs}ms:`,
          err instanceof Error ? err.message : err
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  async function start() {
    await runMigrationsWithRetry();
    await seedMxDeckForTenants();
    // Express 5 routes listen errors (e.g. EADDRINUSE) into this callback instead of
    // throwing them as an unhandled 'error' event — without this check the process
    // would log "listening", stay alive, and serve nothing.
    server = app.listen(port, (err?: Error) => {
      if (err) {
        console.error("[neocrm-api] failed to listen:", err);
        process.exit(1);
      }
      console.log(`[neocrm-api] listening on http://localhost:${port}`);
    });
  }

  start().catch((err) => {
    console.error("[neocrm-api] failed to start:", err);
    process.exit(1);
  });

  /**
   * Cloud Run sends SIGTERM before stopping an instance (scale-to-zero, new revision) and
   * allows ~10s. Stop accepting connections, let in-flight requests finish, return pooled DB
   * connections to Supabase instead of leaving them to time out, then exit.
   */
  function shutdown(signal: string): void {
    console.log(`[neocrm-api] ${signal} received, shutting down`);
    setTimeout(() => process.exit(0), 9_000).unref();
    const closeDb = () =>
      getDb()
        .end()
        .catch((err: unknown) => console.error("[neocrm-api] pool close failed:", err))
        .finally(() => process.exit(0));
    if (server) server.close(() => void closeDb());
    else void closeDb();
  }
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}

export { server };
