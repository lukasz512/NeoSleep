## Refined User Story: Patient app, Progreso tab (NEO-348)

**As a** patient in treatment, **I want** to log how my night went and see whether my nights are getting calmer, **so that** I stay with the treatment and my care team sees the trend.

Decisions (NEO-333 round 5, 2026-12-28): D2 manual entry (% calm, hours) now, report photo and audio later; D3 sleepiness is our own 1-5 question (no Epworth name or content).

### Design
`patient_night` holds one row per patient and date: % calm, hours slept and 3 morning answers (device worn, sleepiness 1-5, jaw pain). A second entry for the same date replaces the first. The view lists the nights and shows the average % calm of the last 7 logged nights next to the 7 before them. The numbers are never presented as an apnea result; apnea figures come only from the sleep study.

### Acceptance Criteria
- [ ] AC1: POST `/patient-app/nights` saves a night and GET `/patient-app/nights` returns only the signed-in patient's nights, newest first, 401 without a token.
- [ ] AC2: Out-of-range values (calm outside 0-100, hours outside 0-16, sleepiness outside 1-5, bad date, future date) are 400; the same date twice keeps one row (last write wins).
- [ ] AC3: The Progreso view (en/pl/mx) shows the form, the nights list, the recent-vs-previous average, and empty and error states.
- [ ] AC4: A real-backend e2e logs a night and sees it in the list.

### Out of scope
Report photo attachment, audio, clinician view of nights, push reminders.
