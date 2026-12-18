## Refined User Story: One definition of each API shape, in `@neo/contracts` (CORE-382)

**Classification**: refactor
**Raw input**: "hoisting - what in the project could be hoisted? ... all 5 should go up, create tickets and start with the most important one."

### As a developer changing an API response, I want the shape defined once, so that the PWA and the API cannot drift apart silently.

### Stakeholder Notes
- 👤 User: no visible change.
- 🏢 Client: none.
- 🩺 Patient: none.
- 🚀 NeoCRM/Platform: `packages/contracts` (types only, built like `@neo/device-order`) holds the shared shapes; work board first, other domains follow in later steps of this ticket.
- ⚖️ Compliance: no early flags.

### Acceptance Criteria (testable)
- [ ] AC1: The work board DTOs (status, link, label colour, AC map, verify result, actor) are defined in `@neo/contracts` and the PWA and API import them; the API's runtime lists provably cover the contract unions.
- [ ] AC2: A guard fails when a type that `@neo/contracts` exports is declared again in `apps/pwa/src` or `apps/api/src`.

### Open Questions
- none

### Hand-off
→ `/dev core-382`
