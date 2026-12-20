# Test strategy (CORE-391, ADR-030)

## The layers

| Layer | Tool | Where | Proves |
|---|---|---|---|
| Unit and component | Vitest | next to the code (`*.spec.ts`) | one function or component behaves |
| API integration | Vitest + real PostgreSQL | `apps/api/src/**` | route, SQL, RBAC and tenant isolation work together |
| End to end | Playwright | `apps/pwa/e2e` | the whole path: screen, API, DB, every screen showing that data |
| Tooling | `node --test` | `infrastructure/scripts`, `.claude` | scripts and hooks |

## Rules

1. Every acceptance criterion has a test tagged `@<TICKET> ACn` (CORE-182). Class A: no exceptions.
2. API tests never mock PostgreSQL.
3. Coverage floors per class are in `risk-classes.md`. They only go up.
4. A test is deleted only with before/after proof (coverage and AC list unchanged).

## Commands

```bash
pnpm test-db up --migrate   # once, for API tests
pnpm coverage               # all workspaces, reports in coverage/<workspace>/
node infrastructure/scripts/coverage-summary.mjs   # one table
```

CI runs the same with `--coverage` and publishes the table in the job summary plus the `coverage` artifact. Informational until CORE-394.

## Certification map

| Evidence an auditor asks for | Where it lives |
|---|---|
| Requirement | `docs/stories/<ticket>-<slug>.md` (AC1..n) |
| Test for each requirement | test title tag `@<TICKET> ACn`, listed by `story-coverage.mjs` |
| Result | CI run and coverage artifact per commit |
| Risk classification | `docs/testing/risk-classes.md` |
| Rationale | ADR-030 |

The generated traceability matrix (requirement → test → result) is CORE-395.
