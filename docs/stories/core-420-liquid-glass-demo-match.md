## Refined User Story: Tahoe glass matches the approved demo

**Classification**: bug
**Raw input**: CORE-412 glass looks flat in the running app and does not resemble the approved demo Artifact.

### As a rep or admin, I want the glass surfaces to look like the approved demo so that the Transparency slider visibly does something

### Stakeholder Notes
- 👤 User: the blur is only visible when there is colour behind the glass; the app page was flat white.
- 🏢 Client: the demo to the client on 2026-12-08 must match the app.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: backdrop is a token (`--glass-backdrop`), so tenants can restyle it.
- ⚖️ Compliance: no flags.

### Medical-Industry Trend Check
- n/a — internal visual change

### Acceptance Criteria
- [ ] AC1: a signed-in user sees a colour backdrop behind the app content (light and dark), so the glass blur has something to show.
- [ ] AC2: the glass rim, sheen and shadow use the approved demo's values, in light and dark.

### Open Questions
- none

### Hand-off
→ `/ship-artifact`
