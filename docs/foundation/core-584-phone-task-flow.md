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

### Acceptance Criteria
This document is the plan only. Each slice ticket carries its own story, criteria and tests; the first is CORE-586.

### Decisions (round core-584-r1, 2026-12-18)
- D1 capture: one field, AI drafts the ticket (CORE-588).
- D2 screenshots: Apple Shortcut in the share sheet (CORE-589).
- D3 recordings: up to 100 MB; video deleted when the ticket closes, frames kept 30 days (CORE-590).
- D4 start: at once, with a push. His comment: big work gets a question artifact, small work gets the change, artifact and PR for approval (CORE-591). Read as every new ticket, with a daily cap; confirmation asked in the thread.
- D5 order: E1 in parallel with glass panels (CORE-592) and swipe-to-close (CORE-593).
- Proposals: all 25 picked (second submission).

### Proposals
- P1 create feedback (CORE-586).
- P2 draft autosave, P3 quick add, P6 screenshots with drawing, P7 auto context (CORE-595).
- P4 one dictation field (CORE-588), P5 Apple Shortcut (CORE-589).
- P8 epics, P9 cleanup (CORE-596).
- P10 big artifact button, P11 decisions on card, P13 My today (CORE-597); P12 push (CORE-591).
- P14 glass panels (CORE-592), P15 swipe to close (CORE-593).
- P16 full-screen forms, P17 scrollable tabs, P18 touch and haptics (CORE-598).
- P19 one question per screen, P20 QR welcome, P21 send link, P22 landscape signature (CORE-599).
- P23-P25 motion (CORE-594).

First: CORE-586 (failed create must be visible).

### Hand-off
`/arch assess` for media upload and epics, `/ux` for the mobile UI epic.
