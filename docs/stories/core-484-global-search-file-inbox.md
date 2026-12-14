## Refined User Story: Global search takes files and voice, and proposes actions

**Classification**: feature
**Raw input**: Add the "+" attach button and voice recording to the global (AI) search. Dropping a file anywhere in the app opens the search and offers what to do with it: attach to the patient, create a new patient (visit later). A doctor or receptionist approves every proposal.

### As a receptionist or doctor, I want to drop a document on the app (or add it with "+") and get proposed actions so that I attach it to the right patient without hunting through screens.

### Decisions (round 1, answered 2026-12-12)
- D1: palette UI first; every file is a `document_inbox` row with a status from day one. Background worker and Inbox view come later, no data migration.
- D2: document content does NOT go to an external AI. Proposals use the file name and rules only. The server matches patients from the database. No masking or per-tenant AI flag is needed.
- D3: voice is sent to our API and transcribed; audio is never stored. The transcription provider needs a DPA and zero-retention before any real use.
- D4: files wait in private storage for 7 days, then are deleted automatically. The deadline is shown on the pending list.
- D5: first version proposes only "attach to patient" and "create patient". "Create visit" comes after match accuracy is measured.

### Stakeholder Notes
- 👤 User: receptionists and doctors; today they open the patient and upload by hand.
- 🏢 Client: less admin time per document; every action is approved and audited.
- 🩺 Patient: a wrong attachment puts a document in the wrong chart, so ambiguous matches are never auto-picked.
- 🚀 NeoCRM/Platform: generic for every tenant; the inbox table prepares for mail/WhatsApp intake.
- ⚖️ Compliance: health data (GDPR Art. 9, LFPDPPP). 7-day retention. Audio goes to a transcription sub-processor: DPA + zero-retention required and listed with the tenant sub-processors.

### Medical-Industry Trend Check
n/a — internal tooling; the design choices are legal, not market.

### Acceptance Criteria (each one becomes a tagged test — CORE-182)
- [ ] AC1: A user drops a PDF anywhere in the app → the global search opens with the file shown and the proposals "Attach to patient" and "Create patient"; Esc closes it, the file waits in the pending list for 7 days (only "Delete file" removes it now), and nothing is attached before approval.
- [ ] AC2: A user adds a file with the "+" button in the search box → the same file chip and proposals appear as for a drop.
- [ ] AC3: A user with one clear match picks "Attach to patient" → the file shows in that patient's documents after a reload, and an audit entry names user, file and patient (no content).
- [ ] AC4: A file name matches 2 or more patients → the user sees the candidates and must choose one; nothing is attached before the choice.
- [ ] AC5: A file name matches nobody → the user is offered "Create patient"; after approval the new patient exists, has the file, and shows in the patient list without F5.
- [ ] AC6: A user declines or ignores a proposal → the file stays in the pending list with its deletion date (7 days); after that date it is deleted from storage and the table.
- [ ] AC7: A user presses the microphone, speaks a patient name → the transcript fills the search box and the usual results appear; no audio is stored anywhere.
- [ ] AC8: Microphone permission is denied → the user sees a clear message and can still type.
- [ ] AC9: A file larger than 10 MB, more than 5 files, or a type other than PDF/JPG/PNG/HEIC → it is rejected with a message and nothing is stored.
- [ ] AC10: A user without access to a patient (other scope or other tenant) never sees that patient as a candidate or attaches a file to them.
- [ ] AC11: No file content is sent to any external AI provider; the proposal request carries only the file name and metadata.
- [ ] AC12: The same flow works in PL, EN and MX (all copy from i18n), and the proposals appear in the user's language.

### Open Questions
- [ ] Matching by file name alone is weak (e.g. "wyniki_2024.pdf"). Accept for v1 and let the user always choose from candidates, or add reading of document text locally (OCR on our own server, no external AI) in a later round?
- [ ] Which transcription provider (DPA + zero-retention) and who signs it for each tenant?

### Hand-off
→ `/arch assess` follow-up: ADR for `document_inbox` (columns, statuses, retention job) and the audio transcription path.
→ `/qa`: test plan from AC1..AC12, with a real-backend e2e for AC1, AC3, AC5.
→ `/dev feat`: after the two open questions are answered.
