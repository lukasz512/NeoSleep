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
- [ ] AC1: A user opens an unknown link (signed in or not): the 404 page shows, the URL stays, the round character with "404" appears, and "Go home" leads to their home (login when signed out) while "Go back" returns to the previous page.
- [ ] AC2: A user presses Space or taps the stage on the 404 page: the round character hops over the gaps of a broken bridge and the score counts up.
- [ ] AC3: The character falls into a gap: the game stops, shows the score and "Try again", and Try again starts a fresh run.
- [ ] AC4: A route fails to load (broken chunk or server error): the user lands on the 500 page with the character in full colour, "Try again" (reload) and "Go home".
- [ ] AC5: The game never starts by itself, is labelled for screen readers with its instructions, and a user with reduced motion sees the still character (no idle animation).
- [ ] AC6: Both pages read in EN, PL and MX and follow the tenant theme in light and dark.

### Decided by default (test proves it)
- Theme: the same round smiling character hops over gaps of a broken bridge at night (reuses the stage 2 character, no new art); the dental-bridge tooth option is not built.
- 403 keeps today's behaviour (role guard sends the user to their home); no page for it.
- The game keeps no score between visits and has no network calls.
