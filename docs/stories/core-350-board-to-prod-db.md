## Refined User Story: Move the work board to the prod DB (CORE-350)

**Classification**: infrastructure / data migration (one-way, touches production data)
**Raw input**: "Move the work board to the prod DB; prod becomes the board's home" (ticket CORE-350).

### As Łukasz (platform owner), I want one work board, living on prod, so that I use prod daily and know it works.

### Stakeholder Notes
- 👤 User: today two boards exist. The live one (594 items) sits in the OLD DB behind `neosleep-api-dev`; prod holds a stale curated-copy snapshot (414 items). The CLI, workers and the board UI at pwa.neosleepcare.com can disagree.
- 🏢 Client: no effect. NEO/AJM teams are data on the board and move with it.
- 🩺 Patient: none. The board holds no patient data, but attachments are screenshots of the PWA and may show some, so Storage objects need the same care as the rows.
- 🚀 Platform: board tables are `platform.work_team`, `work_item`, `work_item_event` (append-only trigger), `work_item_attachment`, `work_label`, `work_session_token`. Keys are `<TEAM>-<n>` with per-team counters in `work_team`, so counters must land past the highest key.
- ⚖️ Compliance: session and agent tokens are credentials. Only SHA-256 hashes are stored, but the copy still needs a rollback dump that is kept private.

### Consumer inventory (step 1)
Everything below points at the OLD board today and must repoint:
1. `.claude/local/board.json` `apiUrl` (CLI `pnpm board`, hooks `session-start-lean.sh` and `quality-gate.sh`, ship-artifact, worktree-clean, `board-worker` and `linear-worker` skills). Tokens are per DB, so a new session token must be issued on prod.
2. GitHub secrets `BOARD_API_URL` + `BOARD_AGENT_TOKEN`, read by five workflows: `ci-failure-handoff`, `board-git-state`, `board-verify`, `ci-health` and the verify step of `board-verify`. The agent token is checked against `WORK_BOARD_AGENT_TOKEN_SHA256`, which today exists only in `infrastructure/cloud-run/dev.env.yaml` and must also be in `prod.env.yaml`.
3. Error tickets: `apps/api/src/services/errorTickets.ts` and `db/problemReport.ts` write board rows into the DB of whichever API raised the error. After the move, dev errors would land in the frozen old tables unless they are redirected or switched off.
4. Attachments: bytes live in the private `partner-documents` bucket of the old Supabase project (`ladrzx…`). Prod uses the new project, so objects must be copied and `storage_path` stays valid.
5. QA smoke / `board-verify` log in as platform staff on prod; the Work board verify workflow reads the board over the agent token.
6. Nightly backup (GH secrets) already needs to point at the NEW DB per CORE-189; check it covers the board tables once they live there.
7. Docs that name the dev API as the board host: `CLAUDE_WORKFLOW.md`, `INFRASTRUCTURE.md`, `ADR-019`, `ci-health` comments.

### Plan
1. Dump `platform.work_*` from both DBs (read-only) as the rollback set.
2. Freeze writes on the old board (revoke tokens, API returns 503 on board writes via a flag).
3. In one transaction on prod: replace the snapshot with the old data (ids, keys, events, labels, links, team counters), then verify counts and max key per team. Copy Storage objects.
4. Create a session token on prod, flip `board.json`, GH secrets and `prod.env.yaml`; deploy.
5. Make the old tables read-only (trigger or revoked grants); keep the dump.

### Acceptance Criteria
- [ ] AC1: after the copy, prod `work_item` holds every old item (594+), the same keys, and each team's counter is above its max key (script test against a real DB).
- [ ] AC2: `pnpm board create`, `comment`, `move` work against the prod API with a prod session token.
- [ ] AC3: `work_item_event` history of every item is identical after the copy, in order and with actors.
- [ ] AC4: attachments open on prod (object exists in the new bucket, signed URL returns 200).
- [ ] AC5: a write to the old board is refused after the freeze; reads still work.
- [ ] AC6: the five GH workflows and the hooks read the prod board (no consumer still points at `neosleep-api-dev`).
- [ ] AC7: a rollback dump exists and restoring it into a scratch DB reproduces the old counts.
- [ ] AC8: an error raised by the dev API opens its ticket on the prod board (dev forwards it with the agent token) and writes nothing to the dev board tables.

### Decisions (round core350-r1, answered)
- D1: freeze the old board tables read-only, delete them after 30 days in a separate follow-up ticket.
- D2: error tickets raised by the dev API are written to the prod board (dev calls the prod API). Test errors from dev will therefore land on prod; accepted.
- Default (settled by tests, not asked): the write freeze on the old board lasts only for the copy window; after the copy the old tables stay read-only.
