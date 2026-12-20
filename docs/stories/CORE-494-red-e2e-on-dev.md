## Refined User Story: the pwa e2e suite on dev is green again

**Classification**: test fix. Two real-backend specs went red on dev (run 49104684813) and every PR inherited the red. Both raced the app, not a product defect. The presenter spec was fixed on dev meanwhile (`presenterReady`); this branch fixes the other one: the offline bar and the state view both say "internet connection", a strict-mode violation.

### Acceptance Criteria
- [ ] AC1: the offline-browser spec asserts the "check your internet connection" message in the state view, even when the offline bar says it too.

### Out of scope
- Any change to the presenter or the offline bar themselves.
