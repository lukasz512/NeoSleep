# CORE-391 — Test coverage is measured, classified by risk, and ready for certification

## Story

As Łukasz, I want to see how much of the code the tests exercise, with stricter expectations for clinical and permission code, so that I can show an auditor requirement → test → result and trust that nothing critical is untested.

## Context

- 2026-12-07: no coverage command at the root; each workspace configured coverage differently or not at all. Only 12 of 109 stories have every criterion tagged.
- Decisions D1 to D5 (form test-strategy-r1) are recorded in ADR-030.
- This ticket is the foundation. Blocking thresholds, the traceability matrix, tag backfill, pruning and gap filling are CORE-394 to CORE-398.

## Acceptance criteria

- AC1: One command (`pnpm coverage`) measures every test workspace with the same settings and writes a report per workspace.
- AC2: The coverage table (lines, branches, functions, statements per workspace) is printed by one script and shown in the CI job summary, without failing the build.
- AC3: Every module is assigned a risk class with its floors in `docs/testing/risk-classes.md`, and the baseline numbers are recorded.
- AC4: The test strategy and its rationale (ADR-030) are written down for auditors.
