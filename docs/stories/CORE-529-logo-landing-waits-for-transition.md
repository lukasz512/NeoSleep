## Refined User Story: The app never appears before the logo is home

**Raw input**: the `persistent-logo` AC3 e2e test fails on CI (CORE-510 follow-up).

### As a rep signing in, I want the app to appear only after the logo has really reached its corner, even on a slow device

### Acceptance criteria
- [ ] AC1: the logo's flight reports "done" when its transition has really ended, not when the clock says so; a late-starting transition does not let the app appear early (`packages/ui/src/composables/flyingLogo.spec.ts`).
- [ ] AC2: a flight whose transition never fires still resolves (fallback timer), so the app is never left hidden (`flyingLogo.spec.ts`).

### Out of scope
- The length of the flights.
