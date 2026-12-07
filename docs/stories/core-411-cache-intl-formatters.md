## Refined User Story: Cache Intl.DateTimeFormat instances in appointmentTime

**Classification**: refactor — internal performance, no visible change
**Raw input**: "Is there any place in the app that urgently needs hoisting?" (Łukasz, 2026-12-07, CORE-411). Review found `apps/pwa/src/utils/appointmentTime.ts` builds a new `Intl.DateTimeFormat` on every call, and the calendar and appointment lists call it once per appointment.

### As a rep opening the calendar or an appointment list, I want times to render without rebuilding the same formatter for every row so that long lists stay smooth on a phone.

### Stakeholder Notes
- 👤 User: no visible change; same labels and times.
- 🏢 Client: none.
- 🩺 Patient: none.
- 🚀 NeoCRM/Platform: shared PWA util, benefits every tenant.
- ⚖️ Compliance: none. No data handling change.

### Medical-Industry Trend Check
- n/a — internal change.

### Acceptance Criteria
- [ ] AC1: Rendering many appointments for the same clinic zone and locale builds each distinct formatter once, not once per appointment.
- [ ] AC2: Output is unchanged: clinic-zone times, day labels, zone labels and the DST round-trip stay exactly as before.

### Test Coverage Map
| Acceptance Criterion | Test(s) | How verified |
|---|---|---|
| AC1 | `apps/pwa/src/utils/appointmentTime.spec.ts` › "@CORE-411 AC1 builds each formatter once per locale and zone" | Automated unit test |
| AC2 | `apps/pwa/src/utils/appointmentTime.spec.ts` › existing cases + "@CORE-411 AC2 formats identically with a warm cache" | Automated unit test |
