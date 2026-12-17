## Refined User Story: CORE-533 Work from a phone in a GitHub Codespace

**Raw input**: "I want access through my phone, maybe I should set up a small environment in Codespaces." Decision D1 (phone-access-r1): build Codespaces now. (Łukasz)

### As Łukasz, I want to open a Codespace from my phone and have the app, the keys and Claude Code ready, so that I can work with the Mac switched off

### Acceptance criteria
- [ ] AC1: on Codespace creation each Codespaces secret that is set is written to its local file (`.env`, `.claude/local/qa-dev.json`, ...) with mode 0600, an existing file is never overwritten, and no secret value is ever printed (`infrastructure/scripts/codespaces-setup.test.mjs`).
- [ ] AC2: a secret that is not set is reported by name and does not fail the setup, so the Codespace still opens (`infrastructure/scripts/codespaces-setup.test.mjs`).
- [ ] AC3: `.devcontainer/devcontainer.json` uses Node 22, forwards ports 3000, 5173 and 5174, lists all secrets so Codespaces asks for them, and runs the setup after create (`infrastructure/scripts/codespaces-setup.test.mjs`).

### Out of scope
- A local Postgres: the DB is remote Supabase (`DATABASE_URL`), as `pnpm start` already assumes.
- CORE-534 (one script that mirrors all local files to GitHub secrets).
