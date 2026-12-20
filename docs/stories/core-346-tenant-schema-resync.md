## Refined User Story: create_tenant_schema() matches the live tenant schema (CORE-346)

**Classification**: bug (infra) — dev CI was red on the parity check, which blocks the dev to prod promote.
**Raw input**: "check that dev works and whether I can record on prod" (CORE-189 handover).

### As Łukasz promoting dev to prod, I want a tenant provisioned by create_tenant_schema() to get the same tables as the live schema, so that new tenants have the email delivery log and CI stays green.

### Stakeholder Notes
- 👤 User: no visible change.
- 🏢 Client: a new tenant gets email_send and email_click like existing ones.
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: migrations 073/074 changed tenant tables without regenerating the function; 076 regenerates it.
- ⚖️ Compliance: no early flags.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria (testable)
- [ ] AC1: A schema provisioned by create_tenant_schema() has the email_click table and the widened email_send (document_link_id column, 9 statuses).
- [ ] AC2: The parity check between the function and the reference schema passes on a database built from the migrations alone.

### Open Questions
- none

### Hand-off
→ `/dev fix core-346`
