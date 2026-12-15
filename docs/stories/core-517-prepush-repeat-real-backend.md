## Refined User Story: pre-push repeat-run skips real-backend e2e specs

**Classification**: tooling (git hook), no UI, no data.
**Raw input**: a new real-backend e2e spec (CORE-444) cannot be pushed: the CORE-497 repeat-run uses the harness config, which has no API or globalSetup. (Łukasz, 2026-12-14, CORE-517)

### As Łukasz, I want the pre-push repeat-run to leave out real-backend e2e specs, so a correct new spec is not blocked by a harness that cannot run it.

### Acceptance Criteria
- [ ] AC1: A new e2e spec that imports `./credentials` is not part of the harness repeat-run.
- [ ] AC2: A new e2e spec that does not import `./credentials` is still repeated 3x.
