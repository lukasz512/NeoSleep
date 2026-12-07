## Refined User Story: One WCAG-safe focus ring (CORE-389)

**Classification**: bugfix
**Raw input**: "The focus on the sidebar Panel item is unacceptable (heavy teal double ring). Find every similar place."

### As a keyboard user, I want one calm, clearly visible focus ring everywhere, so that I can see where I am without a heavy double outline.

### Stakeholder Notes
- 👤 User: thin 2px ring, inset on flush rows so it is not clipped or doubled.
- 🏢 Client: consistent look across tenants (token-driven).
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: one `--focus-ring-*` token set in theme.scss; a guard stops thicker rings.
- ⚖️ Compliance: WCAG 1.4.11 (ring 3.98:1 on white), 2.4.7; forced-colors keeps a transparent outline.

### Acceptance Criteria (testable)
- [ ] AC1: Tabbing to a sidebar nav item shows a 2px inset ring and no Vuetify overlay doubling it.
- [ ] AC2: The global ring is defined by `--focus-ring-*` tokens and no component focus rule paints a ring wider than 2px (static guard).
- [ ] AC3: A focused sidebar item shows only the teal ring (Vuetify's grey `::after` border is hidden), and every top bar control (search, bell, account) has a round focus ring (static guard).

### Open Questions
- none

### Hand-off
→ `/dev fix core-389`
