# NeoSleep: instructions for GitHub Copilot

White-label pharma CRM. pnpm monorepo: `apps/pwa` (Vue 3 rep app), `apps/web` (landing),
`apps/api` (Express + PostgreSQL), shared code in `packages/`. Markets: PL and MX.

`CLAUDE.md` in the root describes the architecture in detail. Its workflow rules (work
board, worktrees, artifacts, hooks) are for Claude Code sessions: ignore them.

## Rules that are never broken

- `apps/api` is the only trust boundary. Frontends hold no secrets.
- No user-facing string in a component: use `$t('key')`. Add keys to `packages/i18n/en.json`
  first, then `pl.json` and `mx.json`; all three stay in parity.
- TypeScript strict. No `any`, no unexplained type assertions.
- Database changes are a new numbered file in `apps/api/migrations`. Never edit an old one.
- API tests run against a real PostgreSQL. Do not mock the database.
- Navigation, labels and feature flags come from configuration, never from a component.
- English only in code, comments and logs.
- Never log or paste patient data, credentials or tokens.
- Before changing a clinical form, read `docs/clinical/protocolo-atencion/README.md`.

## Check your work before finishing

```bash
pnpm -r lint
pnpm -r typecheck
pnpm i18n:parity
pnpm -r test
pnpm tooling:test   # only when scripts, hooks or workflows changed
```

Every fix comes with a test that fails without it. Do not raise timeouts, add retries or
skip a test to make a run green.

## Pull requests

Target `dev`. Never `prod`. Keep the change small and say what was wrong, what changed and
how you checked it. Cite a ticket as a plain `CORE-<n>` or `NEO-<n>`, without
"Fixes" or "Closes".
