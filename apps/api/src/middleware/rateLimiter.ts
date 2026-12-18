import rateLimit from "express-rate-limit";

/** Applied to POST /api/contact — 5 requests per 15 minutes per IP. */
export const contactFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** Applied to POST /invite/accept — public, unauthenticated; 5 attempts per 15 minutes per IP. */
export const inviteAcceptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/**
 * Applied to GET /invite/document — public, token-gated (NEO-51). A doctor
 * opens each of the 2 documents, maybe re-opens after editing details —
 * 30 per 15 minutes per IP is generous for that and still caps scraping the
 * signatory's signature image with a leaked token.
 */
export const invitePreviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/**
 * Applied to the "sign on your phone" routes (CORE-166, CORE-172) — public, token-gated.
 * The desktop polls pickup every 4 s while the QR (15 min) is open: ≤225
 * requests, plus the phone's few; 300 per 15 minutes per IP covers one
 * session and still caps guessing.
 */
export const signatureHandoffLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** Applied to GET /booking/slots and POST /booking/book — public, unauthenticated; 20 requests per 15 minutes per IP. */
export const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** Applied to GET /public/lead/:id — public, unauthenticated; 30 requests per 15 minutes per IP. */
export const publicLeadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** Applied to GET /public/specialists — public, unauthenticated, read-only; 60 requests per 15 minutes per IP. */
export const publicSpecialistsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/**
 * Patient self-fill questionnaire (QR link, /public/questionnaire/:token) —
 * public, unauthenticated. Reads get headroom for page reloads; submits are
 * tight (a patient submits once, and the token is single-use anyway).
 */
export const publicQuestionnaireReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

export const publicQuestionnaireSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** NEO-295: redeeming a patient invite token. 43-char random tokens are unguessable; this only caps probing per IP. */
export const publicPatientInviteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** NEO-335: asking for / entering a patient sign-in code. Per IP; the per-code attempt cap lives in the command. */
export const publicPatientCodeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** NEO-335: refreshing or ending a patient session. Refresh runs on every app start, so the ceiling is higher. */
export const publicPatientRefreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/**
 * Applied to GET /health/pdf — public, unauthenticated, and each call launches
 * a real Chromium render. One shared bucket for all callers (not per IP), so
 * no amount of distributed traffic can make it render more than 3 PDFs a
 * minute; the post-deploy smoke test needs one.
 */
export const smokePdfLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 3,
  keyGenerator: () => "smoke-pdf",
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/**
 * Applied to POST /diagnostics — public and unauthenticated (the website and the
 * PWA's login screen report errors before anyone is signed in), so it gets its
 * own per-IP ceiling on top of the global apiLimiter (NEO-81). 60 per 15 minutes
 * is far above what a real browser sends — reportCaught dedupes identical errors
 * for 5 s — and low enough that nobody can flood platform.diagnostics.
 */
export const diagnosticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/**
 * Applied globally — 1000 requests per 15 minutes per IP (~1/s sustained).
 *
 * Was 200, which one active PWA user exceeds within minutes (every list view fans out into
 * several calls, and each 429 triggers a POST /diagnostics that is itself limited). On Render
 * the counter was reset by frequent restarts, which hid this; on Cloud Run (NEO-45) the
 * instance lives longer and users started getting 429s. Brute-force-sensitive routes keep
 * their own much tighter limiters (login, invite accept, public forms).
 */
/** The patient's appointment page (/a, CORE-25): lookup on every visit. */
export const publicAppointmentReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/** Confirm / can't come / stop emails — a handful per visit at most. */
export const publicAppointmentWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // API_RATE_LIMIT_MAX is set only by the Playwright API webServer: a flake hunt repeats each spec 20x
  // from one IP and the pages poll, which passes 1000 calls in minutes. Unset everywhere else.
  limit: Number(process.env.API_RATE_LIMIT_MAX) || 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

/**
 * Applied to POST /problem-reports — signed-in users only, so it is keyed by user
 * (not IP): 5 reports per hour each. Mount it after requireAuth.
 */
export const problemReportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => `problem-report:${req.user?.sub ?? "anonymous"}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many reports, please try again later" },
});

/**
 * Applied to POST /ai/chat (CORE-274) — per signed-in user, not IP: 20 questions per
 * 10 minutes each. Every question costs tokens, so this is also the budget cap.
 * Mount it after requireAuth.
 */
export const aiChatLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `ai-chat:${req.user?.sub ?? "anonymous"}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many questions, please try again later" },
});

/** POST /api/v1/search (CORE-292): 30 searches per 10 minutes per user. Mount after requireAuth. */
export const searchLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  // Raised only by playwright.config.ts's API webServer (repeated multi-browser runs share one user); unset elsewhere.
  limit: Number(process.env.SEARCH_RATE_LIMIT_MAX) || 30,
  keyGenerator: (req) => `search:${req.user?.sub ?? "anonymous"}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many searches, please try again later" },
});

/** Applied to POST /work-capture (CORE-589) — token-gated phone capture; 30 per 15 minutes per IP stops a leaked token flooding the board. */
export const workCaptureLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  // Bad-token 401s are cheap (checked before the body is read) and must not eat the owner's budget.
  skipFailedRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});
