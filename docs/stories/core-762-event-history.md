# CORE-762 Event history: every event leaves a trace

Status: draft for decision. Written 2026-12-29 after an admin saw "Something went wrong on our side" on dev and no row existed in any table.

## Problem (use case UC-1)

An admin on dev got the 5xx screen (`common.error.server`). Checking `platform.diagnostics` on dev: no row for that day (last dev row 2026-12-02). Even when a row exists, `insertDiagnostic` groups by hash and overwrites `request_id`, `user_id` and `metadata` with the latest hit, so single events cannot be reconstructed. A 502/503 from Cloud Run never reaches `errorHandler`. No usage analytics exist.

## Target outcomes (built in follow-up tickets)

Outcomes the event history must reach; each becomes a ticket with its own acceptance criteria.
- T1 An admin who saw an error screen can enter the request id shown on it and see: who, role, tenant, region, route, method, status, duration, app and API version, stack, linked ticket, and the events before and after in the same session.
- T2 Every API request that ends in 4xx/5xx, and every error that never reached the API (network, 502/503, timeout), is stored as one row.
- T3 Every login, logout, failed login, role change, PCF save, notification send and calendar change is stored as one row with actor and target.
- T4 Screen views and key clicks are stored per user with route and duration.
- T5 A password, token, or health value never appears in plaintext in any event row (test scans stored rows).
- T6 The same history can be queried per tenant and per module, and later moved to its own database without changing callers.

## Acceptance criteria (this ticket)

- AC1 Creating a Claude Docs doc through the Artifact tool is denied, so a page cannot skip the skill template.
- AC2 The same call passes when Łukasz has created .claude/local/docs-ok.

## Architecture opinion on the idea (history as a separate DB, index plus refs per module)

Direction is right: platform DB, one DB per client, history separate. Three corrections:
1. Split two things that look alike. (a) **Audit log**: legally required, append-only, who changed which record, kept for years, per tenant (patient data stays in the tenant's region). (b) **Telemetry**: errors, page views, clicks, heatmaps, high volume, short retention (90 days raw, aggregates for longer). Different retention, access, volume, so different stores.
2. Do not build an "index with references into every module table". Cross-DB references have no foreign keys and break when a module changes. Use one **event envelope** instead: `event_id, ts, tenant, region, actor_id, actor_role, session_id, request_id, module, type, target_type, target_id, status, duration_ms, payload_json (already redacted), app_version`. Modules write events through one function. The payload holds the module detail. The record itself stays in its module table; the event only points to it by id.
3. Order of work: one append-only `event` table now, in the platform DB, with `tenant_slug` on every row and a writer interface behind it. Moving it to a separate DB later is then a connection change. Do not start with two databases: one person cannot operate that yet.

## What to store, hash, encrypt, never store

| Class | Examples | Rule |
|---|---|---|
| Never | passwords, tokens, session cookies, API keys, full card data | not stored; scrubbed at the writer |
| Pseudonymised | user id, email, IP | stored as id; email and IP as keyed hash or truncated; raw email only in `users` |
| Encrypted (field level) | patient name, PESEL, diagnosis text, free text from PCF | never copied into events; event holds only `target_id` |
| Plain | route, module, event type, status, duration, versions, role | stored |

Existing building block: `scrubForTicket` in `apps/api/src/services/errorTickets.ts` (emails, JWTs, UUIDs, phones). Generalise it into a shared redactor used by every event write. Breach, retention and access to this data are GDPR and (MX) LFPDPPP questions. An admin-only view with its own access log is required.

## 20 metrics (white label plus sleep medicine)

Platform health (white label)
1. Error rate per route and per tenant (5xx / requests)
2. API latency p50 / p95 / p99 per route
3. Availability and cold-start rate per environment
4. Crash-free sessions per app version
5. Time from error to ticket to fix (mean time to repair)

Adoption and usage
6. Daily and weekly active users per tenant, role, region
7. Views per module and feature (which screens are never opened)
8. Session length and sessions per user per week
9. Funnel completion for key flows (login, add patient, PCF, order) with drop-off step
10. Feature flag adoption per tenant

UX signals
11. Rage clicks and dead clicks per screen
12. Click and scroll heatmaps per screen and viewport
13. Form abandonment and field-level error rate
14. Search with zero results
15. Time to first action after login

Business and clinical workflow (NeoSleep)
16. Patients created, active, and lost to follow-up per week
17. Sleep study to diagnosis to treatment-plan conversion and the time between steps
18. PCF completion rate and time to complete per visit
19. Orders submitted, rejected by partner, delivery lead time
20. Notification delivery, open and action rate; appointment no-show rate

Heatmaps and mouse maps: use a self-hosted tool or an event stream of normalised click coordinates per route. Not a third-party recorder on screens with patient data (session replay would capture it). Decision needed.

## Cybersecurity skill

No skill covers this infrastructure today (`/qa` has an OWASP review, `/cybersec` is a mentor). Proposal: a new skill `observability` (event envelope, redaction rules, retention, access, "which field goes in which class") plus a check in the pre-push gate that fails on new event writes without a class.

## Harness: questions at the start of every thread

Today the rules sit in CLAUDE.md and a once-per-session hook. Better: a `UserPromptSubmit` check that, for any new feature or incident, asks the same eight questions and refuses to plan until each has an answer: what is logged, who can see it, what is encrypted, what is the retention, how is it measured, which tenant and region, which doc is updated, which test proves it. Put it as a template at `docs/stories/_template.md` that `/enrich-user-story` fills, with a gate that rejects a story missing a section.

## Do you need another developer

Not as a replacement for a harness, but yes for a different reason. The harness is good at preventing regressions and poor at deciding priorities. What you describe (drift, no health monitoring, no documentation for grants) is an ownership gap, not a typing gap. Suggested split: Claude keeps the volume of implementation; a part-time senior engineer (4-8 h a week) owns architecture decisions, security review and the on-call rota. Funding bodies also usually want a named technical owner. This is a business decision for you.

## Open decisions (need Łukasz)
1. One `event` table in platform now, DB split later: yes / no.
2. Audit (kept years) and telemetry (90 days) as two tables: yes / no.
3. Heatmaps: self-hosted event stream, no session replay on patient screens: yes / no.
4. Create skill `observability` and the story template gate: yes / no.
