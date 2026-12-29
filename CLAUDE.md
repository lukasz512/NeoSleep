# NeoSleep — Claude Code Instructions

## Project Overview
pnpm monorepo: 2 Vue 3 + Vite apps + 1 Express API server + PostgreSQL (Supabase for MVP).
White-label pharma CRM SaaS. Tenants = pharma companies. Users = their field force (reps, KAMs, MSLs, FFMs).
Active markets: **PL, MX**. Thailand planned. One tenant can operate in multiple countries — country is a `region` attribute on users/territories, NOT a separate tenant.

## Terminology
- **HCP** = Healthcare Professional (doctors, dentists, ENT, pulmonologists, GPs)
- **HCO** = Healthcare Organization (clinic, hospital, practice)
- **MR / Rep** = Medical Rep / Sales Representative (field rep, primary app user)
- **KAM** = Key Account Manager (manages hospitals/large clinics, multi-stakeholder)
- **FFM** = Field Force Manager (manages a team of MRs, tracks team KPIs)
- **MSL** = Medical Science Liaison (scientific/educational HCP engagement, not promotional)
- **PCF** = Post Call Form (form filled after each HCP visit)
- **Tenant** = white-label client (pharma company licensing the platform)
- **Region** = country/territory grouping (PL, MX, TH) — attribute on users and HCPs, not a tenant

```
apps/pwa/         → Main PWA (sales rep CRM, mobile-first)
apps/web/         → Marketing landing (public)
apps/api/         → Express API server (trust boundary, owns auth + secrets)
apps/api/client/  → @neo/api-client — frontend HTTP fetch wrapper (kept next to the API it calls)
apps/telegram/    → Telegram bot
packages/         → Shared packages (@neo/ui, @neo/stores, @neo/vuetify)
packages/i18n/    → en.json, pl.json, mx.json (source of truth), plus locale-bound composables (useDocumentLang)
packages/brand/   → Design tokens, logos, fonts, shared global CSS (transitions.css) — per-tenant branding is DB-driven via app_config, not more folders
infrastructure/   → Docker Compose, nginx, scripts
docs/             → Architecture docs, ADRs, docs/foundation/ (backlog, presentations)
```

## Architecture Rules (NEVER violate)

1. **API server is the only trust boundary.** Frontends have zero secrets. All auth, DB, external APIs go through `apps/api/`.
2. **Views vs. Data separation.** Navigation items, labels, icons, feature flags → config-driven, never hardcoded in components. White-label tenants swap data layer only.
3. **All copy in i18n JSON.** Never hardcode user-facing strings in components. Use `$t('key')`.
4. **TypeScript strict.** No `any`, no type assertions without justification.
5. **No mock-only tests for the API server.** Integration tests must hit real DB (lessons learned from prod divergence).

## Tech Stack
- Vue 3.5, Vite 7, Pinia 3, Vuetify 3.12, Vue Router 4.5, Vue i18n 10
- Express 4, PostgreSQL 15 (pg 8), express-session, bcrypt, Resend (transactional email)
- **DB hosting: Supabase** (managed PostgreSQL, schema-per-tenant, built-in auth helpers, RLS)
- Vitest 4, ESLint 9, TypeScript 5.6, Prettier 3.2
- pnpm 9 workspaces, Husky pre-commit hooks

## Key Paths
- API routes: `apps/api/src/routes/`
- API auth: `apps/api/src/auth.ts`
- DB schema: `apps/api/migrations/` (run in order)
- App router: `apps/pwa/src/router/`
- App stores: `apps/pwa/src/stores/`
- App composables: `apps/pwa/src/composables/`
- API composable: `apps/pwa/src/composables/useApi.ts` (use this for all API calls)
- App config: `apps/pwa/src/composables/useAppConfig.ts`
- Tenant config: DB-driven, `app_config` table (tenant schema) — not a filesystem path
- Clinical protocol (source of truth for clinical forms and the treatment flow, by Dra. Lorena): `docs/clinical/protocolo-atencion/README.md`; read it before changing any clinical form

## Database

### Multi-tenancy model: schema-per-tenant on Supabase
- Each pharma company (tenant) gets its own PostgreSQL schema: `tenant_<slug>` (e.g. `tenant_acmepharma_pl`)
- Shared `platform` schema for system-level tables (`platform.companies`, `platform.tenants`, `platform.users`, `platform.feature_flags`, `platform.lookups`, the work board)
- Supabase project: single instance for MVP. Connection string in `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` env vars (API server only — never frontend)
- Migrations: `apps/api/migrations/` — numbered `.sql` files, run on API server startup via `db/migrations.ts`
- New tables → always add a new numbered migration, never mutate old ones

### Identity types — do NOT conflate:

FHIR R4-aligned schema. All tables use singular names, no `tbl_` prefix.

| Table | Who | Auth | App |
|---|---|---|---|
| `users` + `identities` | Internal: reps, managers, admins (pharma company employees) | Google OIDC + password | apps/pwa |
| `practitioner` + `identities` | Healthcare Professionals (doctors, specialists) | magic link (planned) | HCP portal (future) |
| `patient` + `identities` | Patients referred by HCPs | TBD (future) | TBD |

`identities` is the shared base table (TPT pattern) — `users`, `practitioner`, `patient`, `lead` all extend it via `identity_id`. Do not use `person` anywhere in this project — `identities` is the only name for this concept, in schema, code, and docs.

Platform schema: `platform.companies`, `platform.tenants`, `platform.users`, `platform.feature_flags`, `platform.lookups`

Tenant schema (actual, per `apps/api/migrations/001_tenant_schema.sql` + `003_practitioner_drop_duplicate_salutation.sql`, the latter being the current `create_tenant_schema()` definition): `identities`, `users`, `user_roles`, `territory`, `organization`, `practitioner`, `patient`, `lead`, `supplier`, `sleep_study`, `treatment_plan`, `purchase_order` + `purchase_order_item`, `product`, `presentation`, `encounter` (+ `encounter_product`, `encounter_presentation`), `visit_plan`, `consent`, `efpia_disclosure`, `audit_log`, `conversation` + `message` (WhatsApp/SMS/email/in-app), `notification` + `notification_delivery`, `push_subscription`, `file_attachment`, `event` + `event_attendee`, `support_ticket`, `sample_batch`/`sample_stock`/`sample_transaction`/`sample_request`, `segment`, `lookup`, `app_config`, `i18n_overrides`, `training_course`/`training_lesson`/`training_progress`, `kpi_snapshot`, `sync_queue`

**OPEN QUESTION**: HCP auth strategy — magic link vs. separate OIDC. Decide before building HCP portal.

## Auth
- Session cookie (httpOnly), remember-me tokens
- Roles (`user_roles` CHECK, migration 013): `admin`, `manager` (the FFM), `kam`, `msl`, `rep`, `doctor` — region-scoped. Check the migration, not this line, before an RBAC decision
- RBAC middleware: `apps/api/src/auth.ts`
- `practitioner` auth: magic link planned — NOT YET IMPLEMENTED (needs architecture decision first)

## i18n
- Active languages: EN, PL, MX (Mexican Spanish)
- Internal locale IDs: `en`, `pl`, `mx` — `mx` is the app's internal key for `es-MX` (Mexican Spanish). The browser locale `es-MX` maps to `mx` internally via `i18n.ts`. Do NOT rename to `es-MX` — it is used consistently as a short key throughout the codebase.
- Add keys to `packages/i18n/en.json` first, then run `pnpm i18n:extract`
- Never leave a key only in one language file — CI enforces parity
- RTL: not needed now. Thai (TH) uses LTR — but test font rendering

## Tests
- Run: `pnpm -r test` (all workspaces; the root has no `test` script) and `pnpm tooling:test` (scripts, hooks, skills)
- CI blocks merge if tests fail or if no test files exist
- Pre-commit (`.husky/pre-commit`): lint + typecheck, scoped to `apps/*/src` / `packages/*/src` changes
- Pre-push (`.husky/pre-push`): test, scoped to the workspaces the push actually touched
- **Every acceptance criterion has a test (CORE-182).** Story = `docs/stories/<ticket>-<slug>.md`; criteria are user paths (AC1..n); the proving test carries `@<TICKET> ACn` in its title; a UI change also needs a real-backend e2e (`apps/pwa/e2e`, no harness page). Wire the whole path (API, DB, every screen showing that data), not just the screen. `story-coverage.mjs` blocks pre-push, CI and the handover on gaps.

## Dev Workflow
```bash
pnpm start             # Docker (Postgres) + API server + app concurrently
pnpm build:pwa         # Build app
pnpm build:web         # Build website
pnpm ci                # Full CI gate: lint + typecheck + test
pnpm i18n:extract      # Extract new i18n keys from source
pnpm i18n:prune        # Mark unused keys
pnpm worktree:clean    # Dry-run: which worktrees/branches look closed (--auto removes all merged ones; runs by itself at session start)
```

## Workflow rules (full text + rationale: `docs/CLAUDE_WORKFLOW.md`, read it when shipping)
Hooks enforce all of these (`.claude/hooks/`, `quality-gate.sh`), so a block names what's missing.
- **Ticket first**: every change, trivial too, gets a ticket on the work board (`pnpm board create --team … --title … --body '## Problem / ## Change / ## Done when'`, ≤1500 chars; it lands in Building with the `session` label). A side ticket nobody is building yet takes `--later` and lands in Backlog; Building without a branch for 3 days goes back there by itself (CORE-223). The board's session token lives in `.claude/local/board.json`. The team is **CORE** (platform, every tenant) or **NEO** (NeoSleep client work); when unsure, CORE. Keys are listed in `.claude/ticket-teams`.
- **Worktree per thread, never ask**: `EnterWorktree("<ticket-id>-<slug>")` before the first edit, then `pnpm board branch <KEY> <branch>` and comment it (`pnpm board comment`).
- **Claude opens the PR, Łukasz merges (CORE-688, 2026-12-20).** Push the branch (`git push -u origin <branch>`); once CI on HEAD is green and the branch merges cleanly, run `pnpm pr:open --title … --summary … --kind …` and hand him the PR link. Claude never merges. Never push to dev/prod, never force-push. Cite tickets as a plain `NEO-<n>`, never `Fixes/Closes/Resolves`. Renovate is the only bot that opens PRs.
- **Artifact for every change** via `/ship-artifact`: What changed / Run it locally / Verify it. A UI change also needs a real before/after. It carries 3 links (Artifact, board card, VS Code session), plus the PR button once pushed, and gets one line in the Change Index. Link it on the ticket (`pnpm board link`) and move the ticket to **Needs Review** (`pnpm board move <KEY> needs_review`). Done is reached only through `pnpm board close <KEY>` (CORE-388): it checks `.claude/done-checklist.json` (story ACs tested, a new test red on the old code, tests green, reviewed, handover, landed on dev, no `hold`), and the server accepts Done from a session only with that evidence. The SessionEnd hook runs it on /clear, board-verify runs it after the merge, `pnpm board digest` lists what was closed, and a red verify reopens it.
- **The PR link must be mergeable and CI-green.** Max 2 CI fix attempts, per `.claude/ci-autofix.json`, then escalate. After the merge, verify on pwa-dev (`devVerified` in the marker, `smoke-dev-bundle.mjs` + `smoke-dev-ui.mjs`, QA creds only in `.claude/local/qa-dev.json`).
- **Questions** come as a 3-button `/decision-form` (TDD first: what a test settles isn't asked). **Final replies** are ≤2 sentences + anything he must act on. The per-prompt hook injects both rules once per session.
- **Session cost (CORE-103)**: subagents default to Sonnet, so pass `model: "haiku"` for Explore/search. When the context guard fires, write `.claude/local/handoff/<topic>.md`. Compaction is automatic near ~175k (`CLAUDE_CODE_AUTO_COMPACT_WINDOW`=200000 in settings.json, CORE-426, widened from 140000 after autocompact thrashing); past 185k the guard is a hard stop: handoff, then /clear. Offload only CI waits and screenshots to `model: "haiku"` subagents (never code edits; log reads stay in the main session). Ship in a fresh session only for UI changes; every other change ends in the same session with `build.mjs light … --post`. 1 ticket = 1 session: after the handover, suggest /clear. Small related tickets may share a session while the context stays under ~150k; no long-lived sessions for routine work.
- **Lean handover (CORE-247, CORE-300)**: before/after goes on the board card as text (`build.mjs` requires it; `pnpm board move <KEY> needs_review --before-after "…"` writes it into the card's own field, in addition to the Artifact page, which every task still needs: CORE-278). One background `ci-wait.mjs` per push, never a poll loop; render the Artifact once, publish at most twice. `node infrastructure/scripts/session-usage.mjs --since <date>` shows where the tokens went.
- Merged worktrees/branches are auto-removed at session start. To see what's left, run `pnpm worktree:clean`; never raw `git branch -D`.

## Deployment
- `apps/pwa` / `apps/web`: FTP to GoDaddy (current, to be migrated to VPS)
- `apps/api`: Google Cloud Run (project `neosleep-api`, us-west2), services `neosleep-api-dev` / `neosleep-api-prod`, deployed by `.github/workflows/deploy-api.yml` on push to `dev` / `prod`. Runbook: `docs/RUNBOOK_API_CLOUD_RUN.md` (ADR-025).
- Environments (branch → URL): only `dev` and `prod` exist for now — UAT is removed from the project until reintroduced
  - DEV:  `dev` → pwa-dev.neosleepcare.com (rep app) / dev.neosleepcare.com (website)
  - PROD: `prod` → pwa.neosleepcare.com (rep app) / neosleepcare.com (website)
- CI/CD: `.github/workflows/deploy-pwa.yml`, `deploy-web.yml`
- Promote DEV → PROD via `promote-dev-to-prod.yml` (opens the dev → prod PR; a human merges it)

## What NOT to do
- Do not write non-English text anywhere in source: code, comments, console/log output, script echoes, hardcoded strings. English only, everywhere except `packages/i18n/pl.json` and `packages/i18n/mx.json` and seed/demo data that intentionally represents PL/MX market content
- Do not add a form control whose density or height differs from its siblings (CORE-335): same `density` as the other fields in the file, `apps/pwa/src/__guards__/formControlDensity.spec.ts` fails the build otherwise; a deliberate mix goes in its `MIXED_ON_PURPOSE` with the reason. A new control in a form also needs a real screenshot next to its siblings, not just value/payload tests.
- Do not ship a view web-only (CORE-670): every new or changed view works at 390 px in the same change, has a phone e2e (`test.use({ viewport: { width: 390, height: 844 } })`, no sideways scroll) and a real phone screenshot in the Artifact; the quality gate requires `mobileComparison` in the marker
- Do not paint Cancel/No/Back red (CORE-377): red (`error`) goes only on the action that destroys, and `AppConfirmDialog`'s secondary button is grey by default. Any UI change gets a `/ux` review against its sibling screens before handover; the quality gate requires the verdict as `uxReview` in the marker
- Do not hardcode navigation items, labels or feature flags in components
- Do not put secrets in frontend code
- Do not skip migrations — always add a new numbered `.sql` file
- Do not add translation keys directly in PL/ES files — always start from `en.json`
- Do not bypass Husky hooks (`--no-verify`)
- Do not mock PostgreSQL in API server integration tests

## Current Focus
Live on prod: rep app CRM views, doctor panel, platform admin (work board). Current priorities are the work board's Approved and Building columns, not this file.
