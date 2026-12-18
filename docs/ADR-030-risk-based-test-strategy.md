# ADR-030 — Risk-based test strategy with traceability (certification-ready)

- Status: accepted (2026-12-07, CORE-391)
- Decision by: Łukasz (form test-strategy-r1, D1 to D5)

## Context

The project is test-first in spirit (AC→test gate, CORE-182), but nothing measured how much code the tests exercise, and only 12 of 109 stories had every acceptance criterion tagged to a test. Certification work (IEC 62304, ISO 13485, EU MDR, ISO 27001 A.8.29) asks for one thing the repo cannot yet show: requirement → test → result, with evidence that critical code is tested harder than the rest.

## Decision

1. **Risk-based rigor (D1).** Every module sits in class A (critical), B (standard) or C (supporting) in `docs/testing/risk-classes.md`. Clinical forms, treatment plan, sleep study, patient data and permissions are class A.
2. **Layered thresholds plus diff coverage (D2).** Class A 90% lines, class B 75%, and 80% on changed lines. The ratchet only goes up. Informational first; CORE-394 makes it blocking.
3. **Prune with proof (D3).** A test is removed only in a batch whose coverage and AC list are unchanged before and after (CORE-397).
4. **Active stories get AC tags and missing tests (D4).** Superseded and abandoned stories move to an archive with an annotation (CORE-396).
5. **Hoisting (D5).** One shared coverage preset (`sharedCoverage()` in `vite.shared.ts`), one `@vitest/coverage-v8` entry in the pnpm catalog, one root command `pnpm coverage`. Tests stay next to the code they test.

## Consequences

- Coverage is measured over all `src` files, not only the files a test happens to load, so the first numbers are lower and honest. The baseline is in `docs/testing/coverage-baseline-2026-12-07.md`.
- Raising a floor is a one-line change; lowering one needs an ADR amendment.
- Real PostgreSQL stays mandatory for API tests (project rule), so coverage for the API needs the test DB (`pnpm test-db up --migrate`).

## Follow-ups

CORE-394 thresholds and diff gate, CORE-395 traceability matrix, CORE-396 AC tag backfill and archive, CORE-397 pruning, CORE-398 gap filling.
