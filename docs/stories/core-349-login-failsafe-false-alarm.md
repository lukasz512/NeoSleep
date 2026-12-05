## Refined User Story: signing in fast no longer raises a false "login card stuck" alarm (CORE-349)

**Classification**: bug fix. The CORE-201 entrance failsafe read "badge hidden" as "entrance unfinished". A sign-in that starts its exit animation before the 6 s mark (autofill, a fast typist) hides the badge, so the failsafe reported a false stall and replayed the card.

### As a rep who signs in quickly, I want the login card to leave cleanly, so I never see it replay and the error log stays free of false alarms.

### Context
- Found on pwa-dev: `smoke-dev-ui.mjs` failed with `Login card entrance stuck at "badge"` on desktop and iPhone.
- Fix: the failsafe checks explicit `enterFinished` / `exitStarted` flags instead of the badge's visibility.

### Acceptance Criteria
- [ ] A sign-in that starts the exit before 6 s does not report a stuck entrance and does not replay the card.
- [ ] The failsafe still shows the card, and reports it, when the entrance really stalls (CORE-201 AC2).
- [ ] A rep who signs in right away reaches the app against the real API, and no stuck-entrance report is sent.
