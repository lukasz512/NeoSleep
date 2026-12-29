## Refined User Story: Patient app Avisos tab (NEO-346)

**Classification**: feature (slice of the patient app, NEO-333 umbrella; reads the existing `notification` rows, which are keyed by identity).

### As a signed-in patient, I want to see the notices the clinic sent me and mark them read, so that I do not miss a confirmed visit or a new questionnaire.

### Stakeholder Notes
- Patient: a plain list, newest first, unread clearly marked, a count on the tab.
- Platform: the owner is the token's patient id (resolved to its identity), never a URL parameter; another patient's notice id answers 404.
- Compliance: notices may carry clinical wording; only the owner reads them.

### Acceptance Criteria
- AC1: `GET /patient-app/notifications` returns only the caller's own notices (newest first) with the unread count; another patient's notices never appear.
- AC2: `POST /patient-app/notifications/:id/read` marks the caller's own notice read; a foreign or unknown id answers 404 and changes nothing.
- AC3: The tab bar gains an Avisos tab (config-driven, en/pl/mx) with an unread count; `/p/avisos` lists the notices with an empty state and marking one read clears it from the count.
- AC4: As the signed-in patient, the real-backend e2e opens Avisos from the tab bar, sees the seeded unread notice, marks it read and the badge disappears.
