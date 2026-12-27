## Refined User Story: pnpm status, one screen for the current branch

**Classification**: harness speed-up, approved on the CORE-636 form (A18).
**Change**: `pnpm status` prints ticket, branch, ahead/behind dev, working tree, CI state of HEAD, PR and the Artifact marker in one screen. It only reads; it changes nothing.

### Acceptance Criteria
- [ ] AC1: the ticket key comes from the branch name; a branch without one says so.
- [ ] AC2: the screen shows pushed state, ahead/behind dev, a dirty tree, CI state of HEAD and the PR link when there is one.
- [ ] AC3: it names the next step: commit, push, wait for CI, open the PR, publish the Artifact or merge.

### Out of scope
- Changing any state: status never pushes, opens PRs or moves tickets.
