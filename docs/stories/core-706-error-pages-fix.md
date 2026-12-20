## Refined User Story: Error pages polish after dev verification (fix of CORE-568)

**Classification**: feature
**Raw input**: On pwa-dev the signed-in 404 shows the raw key "user.not-found.title" as the page title and draws a card inside the app card; the signed-out 500 is not centred top to bottom.

### As a signed-in or signed-out user, I want the 404 and 500 pages to look calm and finished, so that a dead end never looks broken

### Stakeholder Notes
- User: a real header title and one frame only; the page sits in the middle of the screen.
- Client: no change to white-label theming.
- Patient: no downstream patient effect.
- NeoCRM/Platform: same ErrorPageShell, one new i18n key per language.
- Compliance: no early flags.

### Medical-Industry Trend Check
- n/a: internal UI change.

### Acceptance Criteria
- [ ] AC1: A signed-in user opens an unknown link: the app header shows "Page not found" (in their language, never a raw key) and the 404 content sits directly in the app card, with no second card and no second logo.
- [ ] AC2: A signed-out user lands on the 500 page: the logo and the glass card are centred top to bottom in the window.

### Decided by default (test proves it)
- Signed out keeps the glass card with the logo above it (CORE-568 decision).
