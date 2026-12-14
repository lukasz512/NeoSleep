## Refined User Story: the pwa e2e suite on dev is green again

**Classification**: test fix. Two real-backend specs went red on dev (run 49104684813) and every PR inherited the red. Cause: both specs raced the app, not a product defect. The offline bar and the state view both say "internet connection" (strict-mode violation), and the presenter counter shows while the PDF still loads, when keys are ignored.

### Acceptance Criteria
- [ ] AC1: the offline-browser spec asserts the "check your internet connection" message in the state view, even when the offline bar says it too.
- [ ] AC2: the presenter specs wait for the deck to be ready before paging, so ArrowRight moves from page 1 to page 2 on a slow CI runner.

### Out of scope
- Any change to the presenter or the offline bar themselves.
