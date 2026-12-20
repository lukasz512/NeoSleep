## Refined User Story: `pnpm gate` runs lint, typecheck and tests for what changed

**Classification**: dev tooling. Before a push, the checks are run by hand per workspace, and the hooks compute the changed set separately.
**Change**: `infrastructure/scripts/gate.mjs`, using `affected-workspaces.sh`, the same helper as the pre-push hook.

### Acceptance Criteria
- [ ] AC1: a diff touching only `apps/pwa` runs lint, typecheck and test for `apps/pwa` and nothing else.
- [ ] AC2: a diff touching only `.claude/` runs the tooling tests and no workspace step.
- [ ] AC3: a diff touching only docs runs nothing.

### Out of scope
- Replacing the pre-push hook or CI (they keep their own scope logic).
