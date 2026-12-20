## Refined User Story: Vulnerable dependencies updated

**Classification**: security maintenance (Dependabot alerts left after CORE-570)
**Raw input**: Update the vulnerable dependencies; first check what CORE-570 (PR #722) already fixed.

### As the platform owner, I want no high or critical advisory in the dependency tree, so that known exploits do not reach the API or the rep app.

### Decisions
- CORE-570 fixed only vite, shell-quote and cross-spawn; 43 advisories (14 high) remained. Direct dependencies move up (vue-i18n, vitest, zod, multer, sanitize-html, express stack); deep transitive ones are pinned with `pnpm.overrides` written by `pnpm audit --fix`.
- Decided without asking: one remaining moderate `semver` advisory under workbox-build waits for its parent release.

### Acceptance Criteria
- [ ] AC1: `pnpm audit` reports no high or critical advisory, and the PWA build, typecheck, lint and every workspace test still pass.

### Out of scope
- Major framework upgrades; the one moderate semver advisory inside workbox-build.
