## Refined User Story: CORE-528 The app appears only after the logo has really landed

**Raw input**: dev e2e was red: `@CORE-510 AC3` failed with the logo 7-24 px off its home when the app appeared, which also blocked PR #693 (Alfred's work board access). (Łukasz)

### As a rep signing in on any device, I want the app to appear only once the logo has finished moving to its corner, so that the logo never jumps or trails behind, even on a slow phone

### Acceptance criteria
- [ ] AC1: a logo flight is reported finished when its transition has actually finished, not when a timer says so; a stuck transition never holds the caller more than 1.5 s past the nominal duration (`packages/ui/src/composables/flyingLogo.spec.ts`; the end-to-end path stays covered by `e2e/persistent-logo.spec.ts` @CORE-510 AC3).

### Out of scope
- Changing the length or easing of any flight.
