## Refined User Story: Patient app Más tab (NEO-337)

**Classification**: feature (slice 3 of the patient app, NEO-333 umbrella; reads endpoints built in NEO-293).

### As a signed-in patient, I want to see my documents, consents and study status in one place, so that I never have to ask the clinic what is on my file.

### Stakeholder Notes
- Patient: older users, plain lists, large touch targets, one tab for everything that is "on my file".
- Platform: read-only; the API already filters every list by the token's own patient id.
- Compliance: shows only the patient's own records; nothing goes to a model.

### Acceptance Criteria
- AC1: The tab bar gains a Más tab (config-driven, en/pl/mx) that opens `/p/mas`.
- AC2: `/p/mas` lists the patient's own studies (Mi camino), documents and consents, with an empty state per list.
- AC3: As the signed-in patient, the real-backend e2e opens Más and sees one study, one document and one consent, and the tab is reachable from the tab bar.
