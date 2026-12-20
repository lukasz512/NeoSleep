## Refined User Story: `pnpm worktree:ready` makes a fresh worktree usable

**Classification**: dev tooling. A fresh worktree has no node_modules, test DB or board token, so the first commit fails on tsc and the first push on ECONNREFUSED.

### Acceptance Criteria
- [ ] AC1: a fresh worktree gets dependencies, the shared test database and the board token from the main checkout.
- [ ] AC2: a board token missing in the main checkout is reported as a warning and does not fail the run.
- [ ] AC3: an already prepared worktree skips install and token, and never overwrites its token.

### Out of scope
- Removing finished worktrees (separate item, CORE-636 form A9/R4).
