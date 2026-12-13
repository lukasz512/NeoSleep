## Refined User Story: A long start-up wait shows the logo, says what is happening and offers a retry

**Classification**: feature (UX). Decisions: form boot-wait-r1 (D1 to D5, all answered with the recommended "more" option, 2026-12-12).
**Raw input**: "We wait very long for the PWA. There is no logo, nothing tells the user what is going on, and the orbs carry no information." (Łukasz)

### As a rep opening the app on a cold API, I want to see the logo and be told when loading takes longer than usual, so that I know the app is alive and can retry

### Facts
- The 401 from `/auth/session` in the console is the normal "not logged in" answer, not the cause.
- The wait on dev is the Cloud Run cold start (min instances 0 on dev, 1 on prod).

### Acceptance Criteria
- [ ] AC1: the static boot splash shows the logo from the first frame, in the light or dark variant to match the theme (`splashWait.spec.ts`).
- [ ] AC2: the wait is staged: nothing extra at first, "loading is taking longer than usual…" (animated dots, bottom of the screen) at 4 s, "almost there…" at 12 s, a "Try again" button at 20 s that reloads; the orbs breathe slowly from 5 s (`splashWait.spec.ts`).
- [ ] AC3: the splash pings the API's unauthenticated `/health` as soon as it paints, in parallel with the bundle download, so a cold instance wakes early; with no API URL it pings nothing (`splashWait.spec.ts`).
- [ ] AC4: all wait copy comes from the i18n JSON (en, pl, mx), in the saved locale, else the browser language (`splashWait.spec.ts`, i18n parity).
- [ ] AC5: the status line is announced politely (`role=status`), stops speaking once the splash is removed, and its motion is off under reduced motion (`splashWait.spec.ts`).

### Not in this ticket (follow-up)
- D2 second half: the splash logo gliding into the login form's logo. The login form has no logo yet, so it needs its own change.
- D5: the post-login logo only when data loads slowly.
- D4 variant "min 1 instance on dev" was not chosen; the ping replaces it.

### Stakeholder Notes
- 👤 User: reps and doctors on any start. 🏢 Client: neutral. 🩺 Patient: none. ⚖️ Compliance: none, the ping carries no data. 🚀 Platform: one extra GET /health per page load (already unauthenticated and rate-limit-exempt).
