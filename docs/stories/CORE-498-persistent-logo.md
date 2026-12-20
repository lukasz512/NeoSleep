## Refined User Story: One logo that never leaves the screen, from the splash to the app bar

**Raw input**: "The logo colour is wrong on light, it appears too fast, then it vanishes. Keep one logo: it goes up when the login form appears, back to the middle, then to the top-left corner. It must not disappear." (Łukasz)

### As a rep opening the app, I want a single logo that travels with me from the splash through the login into the app, so that the start feels like one continuous motion

### Acceptance criteria
- [ ] AC1: the static splash paints one logo element (`#neo-flying-logo`) in both wordmark colours, white on the teal backdrop in light mode like the login (`splashWait.spec.ts`).
- [ ] AC2: the logo can be moved to any element's box and a plain box, keeps its aspect ratio, and the move resolves after its duration (`flyingLogo.spec.ts`).
- [ ] AC3: it is dropped only when a real logo takes over or when the page has no logo spot; without the element every call is a no-op (`flyingLogo.spec.ts`).
- [ ] AC4: in the real app the logo stays on screen through splash, login, sign-in and lands exactly on the app bar's logo (`e2e/persistent-logo.spec.ts`).

### Out of scope
- A message under the logo while data loads slowly after login (D5).
- Tenant-uploaded logos: they keep their own fade-in.
