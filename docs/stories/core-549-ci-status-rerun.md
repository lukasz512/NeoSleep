# CORE-549: a passing CI re-run is reported green

`gh run rerun` keeps the run id. `ci-status.mjs` kept a red verdict for good, so `ci-wait` and the quality gate
kept reporting the failure after the re-run had passed.

## Acceptance criteria
- AC1: after a re-run of a red commit passes, `ci-status` reports green within a minute.
- AC2: while nothing was re-run, the failing test names stay available and the run log is downloaded once per attempt.
