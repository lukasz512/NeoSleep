## NEO-291 NeoSleep AI lives only in the search, for every role

### As any signed-in user, I want to ask NeoSleep AI from the global search, so that I get an answer without a menu entry in my way.

### Acceptance Criteria
- [ ] AC1: The left menu and bottom bar have no NeoSleep AI entry for any role.
- [ ] AC2: After typing a term, the global search offers "Ask NeoSleep AI" to every role (rep and admin alike).
- [ ] AC3: POST /api/v1/ai/chat answers a rep, not only an admin (real DB test).
- [ ] AC4: When ANTHROPIC_WORKSPACE_ID is set, the provider sends it as the anthropic-workspace-id header.
