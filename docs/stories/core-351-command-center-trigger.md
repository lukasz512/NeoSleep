## Refined User Story: Command center stage 1, trigger and AI intro (CORE-351)

**Classification**: feature (stage 1 of the command center; plan and later stages: `docs/foundation/core-292-command-center-scoping.md`)

### As an admin, I want the search to be a single magnifier that shows once that AI sits under it, so that I discover the command center without clutter.

### Acceptance Criteria
- [ ] AC1 Idle trigger shows only the icon; no text and no shortcut in the DOM until the palette is open.
- [ ] AC2 The AI animation (magnifier turns into a rainbow sparkle, about 3.2 s) runs once per login session, after the shell entrance, only for roles that may use AI, and not at all under reduced motion.
- [ ] AC3 After 30 s of app-wide idle one breath (about 3.2 s) plays; never more than one per 5 minutes.
- [ ] AC4 On a phone the opened search is a sheet that slides up; dragging its grabber down moves it with the finger and closes it past a threshold, a short drag snaps it back.
