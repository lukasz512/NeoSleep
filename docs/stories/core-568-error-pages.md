## Refined User Story: Animated error pages and the 404 jump game (stage 3 of 3)

**Classification**: feature
**Raw input**: Unknown links redirect silently to the dashboard and there is no 404 or 500 page. Build animated error pages on the stage 1 state component and the stage 2 character. The 404 is its own screen showing broken infrastructure, with a Chrome-dino-style jump game (sleep or dental theme).

### As a rep, doctor or admin, I want a clear, friendly page when a link is wrong or the app breaks, so that I know what happened, can get back, and a dead end feels calm instead of broken

### Stakeholder Notes
- User: an unknown link or a failed screen load shows what happened and a way out, never a silent redirect.
- Client: white-label look comes from theme colours; the round character is the same everywhere.
- Patient: no downstream patient effect.
- NeoCRM/Platform: reuses AppMascot and AppStateView; the game is a small pure-logic module plus one component.
- Compliance: no early flags; the game stores nothing and sends nothing.

### Medical-Industry Trend Check
- n/a: internal UI change.

### Acceptance Criteria
- [ ] AC1: A user opens an unknown link (signed in or not): the 404 page shows in a glass card with the logo (signed out), the URL stays, the round character with "404" appears, "Go back" sits at the top of the card and "Go home" at the bottom (login when signed out).
- [ ] AC2: A route fails to load (broken chunk or server error): the user lands on the 500 page with the character in full colour, "Try again" (reloads the failed screen) at the bottom and "Go home" at the top.
- [ ] AC3: Both pages read in EN, PL and MX and follow the tenant theme in light and dark.

### Decided by default (test proves it)
- 403 keeps today's behaviour (role guard sends the user to their home); no page for it.
- The jump game is removed from this PR: Łukasz decided (artifact ux-quality-r1, D4) to redesign it from scratch, mockup first, in a follow-up ticket.
