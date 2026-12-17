## Refined User Story: Phone-first task flow

**Classification**: feature
**Raw input**: dictated on the phone (Polish): creating a ticket gave no feedback and it never showed up on desktop; wants to file many tasks from the phone (dictation, screenshots, recordings), open artifacts from the ticket, group work into epics, and make mobile (especially patient screens) modern, with glass panels everywhere and less repetitive entry animation.

### As a platform admin, I want to file a task from my phone in under a minute and get the plan back on the same card, so that I can steer the product without a computer.

### Cause of the lost ticket
The ticket was created on pwa-dev. Its board is read-only (`WORK_BOARD_FROZEN=1`, `infrastructure/cloud-run/dev.env.yaml`), the API answers 503, and `WorkItemDialog.save()` swallows the error, so nothing is shown.

### Stakeholder Notes
- User: Łukasz as platform admin, one-handed, dictating.
- Client: no tenant-facing effect for the board; the mobile UI work does affect reps and patients.
- Patient: patient phone screens (questionnaire, signing, QR) are in scope of the UI epic.
- Platform: the work board is platform-only; mobile patterns (sheets, glass, motion) are white-label.
- Compliance: screen recordings and screenshots can contain patient data. Retention and access need a decision before video upload.

### Medical-Industry Trend Check
- n/a, internal tooling and UI change.

### Acceptance Criteria (first slice: feedback, ticket of its own)
- [ ] AC1 An admin whose create request fails sees the reason on screen and keeps the typed text.
- [ ] AC2 An admin on a read-only board is told so before typing and gets a link to the live board.
- [ ] AC3 An admin who creates a ticket sees a confirmation with its key, and the card is there after a reload.

Criteria for the later slices are written when the decisions below are answered.

### Decisions (round core-584-r1, 2026-12-18)
- D1 capture: one field, AI drafts the ticket (CORE-588).
- D2 screenshots: Apple Shortcut in the share sheet (CORE-589).
- D3 recordings: up to 100 MB; video deleted when the ticket closes, frames kept 30 days (CORE-590).
- D4 start: at once, with a push. His comment: big work gets a question artifact, small work gets the change, artifact and PR for approval (CORE-591). Read as every new ticket, with a daily cap; confirmation asked in the thread.
- D5 order: E1 in parallel with glass panels (CORE-592) and swipe-to-close (CORE-593).
- Proposals picked: P23-P25 (CORE-594).

First: CORE-586 (failed create must be visible).

### Hand-off
`/arch assess` for media upload and epics, `/ux` for the mobile UI epic.
