## Refined User Story: Claude opens the PR once CI is green

**Classification**: workflow change, approved by Łukasz on the CORE-636 form (A4: "Claude opens the PR to dev, you click merge").
**Change**: `pnpm pr:open` creates the PR; the merge stays with Łukasz. CLAUDE.md, `docs/CLAUDE_WORKFLOW.md` and the post-push hook now say so.

### Acceptance Criteria
- [ ] AC1: a branch with green CI, a clean merge into dev and no open PR gets its PR opened.
- [ ] AC2: red or unfinished CI, a merge conflict or an existing PR each refuse with the reason.
- [ ] AC3: the PR carries the template title and a filled Summary; an empty Summary and the shared branches dev/prod refuse.

### Out of scope
- Merging: Claude never merges. Pushing to dev or prod stays blocked.
