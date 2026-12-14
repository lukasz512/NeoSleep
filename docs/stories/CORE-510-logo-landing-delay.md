## Refined User Story: The logo lands without a hop, and shows alone before the login card

**Raw input**: "At the very end the logo jumps up (I think there is a margin under it). It must go. And when the login card appears at the start, add a short delay so the logo is visible in the middle." (Łukasz)

### As a rep opening the app, I want the logo to settle smoothly in the app bar and to be seen alone on the splash first, so that the start feels calm and deliberate

### Acceptance criteria
- [ ] AC1: the landing waits until the app bar has finished its entrance, so the logo ends exactly where the bar logo rests, with no upward hop (`e2e/persistent-logo.spec.ts`).
- [ ] AC2: the login card (and the logo's move up) waits until the logo has been on screen alone for a beat; a page that already took longer adds no extra wait (`flyingLogo.spec.ts`, `e2e/persistent-logo.spec.ts`).

- [ ] AC3: after sign-in the card leaves first; only once it is gone does the logo grow and glide to the middle with a soft start and stop; once the orbs have gone it goes to its corner, and the app appears only after it is there (`e2e/persistent-logo.spec.ts`).

### Out of scope
- Changing the length of the flights themselves.
