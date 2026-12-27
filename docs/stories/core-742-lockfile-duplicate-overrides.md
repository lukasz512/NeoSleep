## Refined User Story: The lockfile stays valid when two PRs add the same override

**Classification**: bug fix (dev lockfile broken after NEO-344 and CORE-710 merged)
**Raw input**: pnpm audit failed on dev with ERR_PNPM_BROKEN_LOCKFILE: duplicated mapping key domutils@<4.1.0.

### As a developer, I want install and audit to work on dev, so that the dependency gate and every CI job can run.

### Decisions
- Keep one copy of each override; decided without asking, a test settles it.

### Acceptance Criteria
- [ ] AC1: `package.json` pnpm.overrides and the overrides block of `pnpm-lock.yaml` contain no duplicate key, and `pnpm audit` runs.

### Out of scope
- Changing which versions are pinned.
