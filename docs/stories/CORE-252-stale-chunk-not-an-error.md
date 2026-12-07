## Refined User Story: A stale lazy chunk after a deploy is not an error ticket

**Classification**: bug fix. CORE-252 and CORE-276 are the same report on two deploys: `Failed to fetch dynamically imported module: …/LoginView-<hash>.js`.
**Cause**: a tab opened before a deploy asks for a chunk that no longer exists. `apps/pwa/src/router/chunkRecovery.ts` (NEO-81) already reloads into the new version with a toast, but the global `unhandledrejection` reporter also files it, so every deploy opens a ticket.

### Acceptance Criteria
- [ ] AC1: a stale-chunk rejection (Chrome, Safari, Firefox, Vite CSS wording) is not reported as an error.
- [ ] AC2: any other unhandled rejection is still reported.

### Out of scope
- The recovery itself (reload and toast) is unchanged and keeps its own tests and e2e (`apps/pwa/e2e/stale-chunk.spec.ts`).
