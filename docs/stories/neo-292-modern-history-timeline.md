## Refined User Story: Modern history timeline (patient, doctor, HCO)

**Classification**: feature
**Raw input**: History of patients, doctors and events should be truly modern: graphical, easy to understand, human readable instead of raw audit data. Decisions in form history-r1 (D1-D5, all "expanded" variants).

### As a rep, doctor or admin, I want one clear graphical history (stage path, icon timeline, story sentences, filters) so that I see where a patient or partner stands and what happened, without reading audit rows.

### Stakeholder Notes
- 👤 User: reps ask "when did we last write and what happens with referred patients"; doctors want last visit, last AHI and the next step first.
- 🏢 Client: a readable relationship history helps the tenant's reps follow up on referred patients.
- 🩺 Patient: no clinical-data change. Allowlist stays; AHI is already visible to the same staff in the patient summary strip.
- 🚀 NeoCRM/Platform: one shared component for patient, doctor and HCO, no per-entity forks.
- ⚖️ Compliance: changes to patient data stay inspectable by anyone with access to that patient; record IDs and audit refs only for admin.

### Medical-Industry Trend Check
- n/a — internal presentation change.

### Acceptance Criteria (each one becomes a tagged test — CORE-182)
- [ ] AC1: A user opens a patient's History and sees a treatment-stage path (qualification, study, therapy, follow-up) with the current stage highlighted, above the timeline, also after a reload.
- [ ] AC2: Each event reads as a plain sentence on a card with an icon node and category colour; no raw JSON, UUID or "update SleepStudy" text appears, even for an unknown field or value.
- [ ] AC3: A user expands "What exactly changed" on a card and sees the before/after in readable labels; a non-admin never sees the record ID or audit reference, an admin does.
- [ ] AC4: A user taps a category chip (visits, studies, treatment, orders, emails, data) and only that category stays; a second tap clears it. Chips are at least 44 px tall.
- [ ] AC5: The patient History shows a milestones strip with the last visit, the latest AHI with its trend, and the next step.
- [ ] AC6: A doctor's History shows the relationship (invites, referred patients, visits, emails, orders), and a separate "Audit" tab (admin only) holds profile edits.
- [ ] AC7: Loading shows a skeleton, no events an empty state, a failed request an error state, in every history view.
- [ ] AC8: Dates and times follow the user's language (PL, MX, EN) through Intl.

### Open Questions
- none

### Decided by default (test proves it)
- Unknown field or value shows a readable fallback (`historyLabels.spec › unknown field never leaks raw value`).
- Loading / empty / error states (`EntityHistoryPanel.spec › loading, empty, error states`).
- Intl dates per locale (`historyLabels.spec › dates formatted per locale`).
- Mobile first, touch targets of at least 44 px (e2e history mobile viewport).

### Hand-off
→ `/dev feat modern-history-timeline`
