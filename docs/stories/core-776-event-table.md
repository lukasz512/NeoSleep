# CORE-776 Event table: every API error leaves a trace

Story: docs/stories/core-762-event-history.md (design). This ticket builds the first slice of the telemetry table.

## Use case
An admin sees "Something went wrong on our side" on dev. Support must find the exact request: who, when, which route, which status, how long, which request id, without any password or token in the stored data.

## Out of scope (own tickets)
Login/logout events, the request id on the PWA error screen, heatmaps, the audit table, the observability skill.

## Acceptance criteria
- AC1: An API 5xx or 4xx writes one `platform.event` row with request_id, tenant, actor id and role, route, status and duration, and a repeat writes a second row (no dedup).
- AC2: Secrets are never stored in plaintext: password, token, cookie and authorization keys, emails, JWTs and bearer tokens are redacted in the stored payload.
- AC3: The table is append-only for the app role: UPDATE and DELETE on `platform.event` are refused.
- AC4: Platform staff read the events of one request id through `GET /api/v1/admin/events?request_id=`; anyone else gets 403.
- AC5: A failing event write never changes the API response to the user.
