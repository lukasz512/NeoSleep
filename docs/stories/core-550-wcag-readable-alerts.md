## Refined User Story: readable alerts, toasts and status colors (WCAG wave 1)

**Classification**: feature
**Raw input**: "Alerts feel oddly colored and get lost; maybe invert them (dark on light theme and the other way round). Check the whole app against WCAG."

### As a user of the app, I want alerts and status colors to stand out in both themes so that I do not miss what needs my action

### Stakeholder Notes
- User: reps read the app on phones in bright light; a faint alert is a missed alert.
- Client: accessibility (WCAG 2.2 AA, European Accessibility Act) shows up in pharma security questionnaires.
- Patient: questionnaire and appointment screens use the same alerts, so errors there get noticed.
- NeoCRM/Platform: status colors are platform tokens, the same for every tenant.
- Compliance: WCAG 2.2 AA is the target (decision D4). No certificate is claimed.

### Medical-Industry Trend Check
- n/a, internal accessibility change.

### Acceptance Criteria
- [ ] AC1 A user saves something and sees a toast on an inverted surface (dark in the light theme, light in the dark theme) with text at 4.5:1 or more.
- [ ] AC2 A user with a form problem sees an inline alert with a tone-colored edge; its text is at 4.5:1 and its icon at 3:1 or more in both themes.
- [ ] AC3 A user sees warning, success, info and error texts and icons at 4.5:1 or more on the card in both themes.
- [ ] AC4 A user can read every informative text and icon: none is faded below 4.5:1 (text) or 3:1 (icon). Disabled and decorative elements are exempt.
- [ ] AC5 No text in the app or the website is smaller than 12px.
- [ ] AC6 A user can tell a card from the page behind it in both themes.

### Decided by default, test proves it
- Fill colors stay as they are; text and icons get a separate darker (light theme) or lighter (dark theme) ink token.

### Open Questions
- none (decision form alerts-a11y-r1: D1 to D5 answered 2026-12-17)

### Hand-off
-> `/dev`
