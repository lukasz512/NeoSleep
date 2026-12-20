## Refined User Story: An API outage is not "check your internet", and Łukasz hears about it at once

**Classification**: bug fix + monitoring. On 2026-12-09 the GCP billing account closed, Cloud Run answered 503 from Google's edge (no CORS headers), the browser reported a plain network error, and the app told doctors "Check your internet connection". Nobody was alerted; the keep-warm and reminder jobs failed all night.

### Acceptance Criteria
- [ ] AC1: a request that never got an answer while the browser is online is shown as "service temporarily unavailable" (calm copy, no mention of the user's connection) with the code `API-UNREACHABLE`.
- [ ] AC2: when the browser itself is offline, the existing "check your internet connection" message stays.
- [ ] AC3: the new copy exists in en, pl and mx.
- [ ] AC4: when a health check fails after a healthy run, Łukasz gets a Telegram message and an email naming the environment and the HTTP status.
- [ ] AC5: a health check that keeps failing does not message again on every run.
- [ ] AC6: when the check recovers, a "recovered" Telegram message and email go out once.
- [ ] AC7: without Telegram or email secrets the alert step only warns; it never fails the workflow.

### Out of scope
- GCP billing-status check (needs a billing-viewer role for the deploy account).
- apps/telegram AI-chat prototype: left as is; alerts use Telegram's HTTP API directly, no bot server.
