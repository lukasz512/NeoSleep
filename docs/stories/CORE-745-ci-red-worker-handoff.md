## Refined User Story: red CI on a work branch reaches a worker within minutes

**Problem**: a red `worktree-*` branch only got a comment (its live session was meant to fix it). When the session is idle or gone the PR sat red until Łukasz tried to merge it. Red dev is CORE-731.
**Defaults**: idle = ticket untouched 30 min (`sessionIdleMinutes` in `.claude/ci-autofix.json`); the sweep runs every 15 min; firing the worker at once needs two optional secrets, otherwise the hourly run picks it up.

### Acceptance Criteria
- [ ] AC1: a red branch whose ticket was touched in the last 30 min only gets the comment.
- [ ] AC2: a red branch whose ticket was idle 30+ min in Building goes to Approved with the ci-autofix comment.
- [ ] AC3: the sweep moves an idle red ticket once, and leaves an active or already-approved one alone.
- [ ] AC4: the worker is fired only when both secrets exist.
