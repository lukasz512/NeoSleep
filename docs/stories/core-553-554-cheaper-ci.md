## Refined User Story: CORE-553 and CORE-554, a cheaper CI and quieter CodeQL

**Classification**: infrastructure (cost and noise)
**Raw input**: The private repo spends about 38k Actions minutes a month against 3000 included. CodeQL also alerts on test files, which never ship.

### As the platform owner, I want CI and security scans to spend minutes only where they add information, so that the repo fits the plan and alerts mean something.

### Decisions
- Decided without asking: CodeQL ignores test files and skips docs-only changes; a work-branch PR copies its own push run (not from forks); the newer-runner flake leg runs on Sundays and manual runs only; a quiet night skips the hunt; Renovate PRs run Chromium only (dev's run after the merge adds WebKit).

### Acceptance Criteria
- [ ] AC1: CodeQL ignores every kind of test file and keeps scanning app and script code.
- [ ] AC2: A work-branch PR check copies the push run of the same commit, names that branch when it failed, and a PR from a fork runs for real.
- [ ] AC3: The nightly flake hunt skips a night with no new commit on dev (except Sunday) and measures the newer runner image on Sundays and manual runs only.
- [ ] AC4: A Renovate PR runs every spec on Chromium only.

### Out of scope
- Making the repository public; changing which checks are required.
