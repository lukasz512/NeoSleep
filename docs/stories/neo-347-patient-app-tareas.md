## Refined User Story: Patient app, Tareas tab (NEO-347)

**As a** patient, **I want** to see what I still have to fill in or sign and do it on my phone, **so that** my visit starts with my file complete.

Decision D1 (NEO-333 round 5, 2026-12-28): the consent is the same text and signature as the QR flow; extra validation (code by email/SMS) and web sign-up come later as their own threads.

### Design
Tareas lists the checklist items the patient can complete (`isPatientCompletable`, status missing or pending_patient). Starting one issues a single-use questionnaire link to the signed-in patient and opens the clinic's existing `/q` flow, so forms, consent text, signature and signed PDF are not duplicated.

### Acceptance Criteria
- [ ] AC1: GET `/patient-app/tasks` returns the signed-in patient's open completable items, and 401 without a token.
- [ ] AC2: POST `/patient-app/tasks/start` issues a link for that patient's chosen items only (unknown key 400, nothing for other patients).
- [ ] AC3: Tareas tab (en/pl/mx) lists tasks, shows empty and error states, and Start opens the flow.
- [ ] AC4: A real-backend e2e opens Tareas, sees a pending task and starts it into `/q`.

### Out of scope
Extra signature validation, account creation from the web, forms the clinician fills.
