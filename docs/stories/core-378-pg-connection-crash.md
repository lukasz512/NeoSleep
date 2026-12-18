## Refined User Story: a dropped database connection no longer crashes the API (CORE-378)

**Classification**: bug (infra) — prod returned 503 on 2026-12-07 after the Supabase pooler dropped a connection.
**Raw input**: "what is the most important task, check the prod logs".

### As a rep using the app, I want the API to survive a database connection dropped mid-request, so that one broken connection does not take the whole service down for everyone.

### Stakeholder Notes
- 👤 User: no visible change; the one request on the broken connection may still fail, the rest keep working.
- 🏢 Client: no more 503 bursts while Cloud Run restarts the instance.
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: pg-pool detaches its error listener while a client is checked out; a client-level handler keeps the process alive.
- ⚖️ Compliance: no early flags.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria (testable)
- [ ] AC1: When the database drops the connection of a client that a request has checked out, the API process raises no uncaught exception.

### Open Questions
- none

### Hand-off
→ `/dev fix core-378`
