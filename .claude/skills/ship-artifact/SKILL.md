---
name: ship-artifact
description: "Builds, publishes and hands over the per-change Artifact from a fixed template: links ticket, branch, PR and session, comments on the board, moves the ticket to Needs Review and writes the quality-gate marker. Use at the end of any change, or to refresh the artifact for a branch."
argument-hint: "[content.json path]"
---

# Ship Artifact

> **Focus**: $ARGUMENTS — a content JSON to render; empty means write one first (Step 1).

Łukasz's standing rule (2026-09-25): after every session the Artifact is **the** deliverable — on the board ticket (`/platform/board`, CORE-187) and in the chat. He needs nothing else. This skill makes it the same shape every time, so he learns where to look. Rules behind it: docs/CLAUDE_WORKFLOW.md "Standing decisions"; `.claude/hooks/quality-gate.sh` enforces the marker.

**Before anything: a board ticket and a branch named after it (NEO-84).** No ticket → `pnpm board create --team CORE|NEO|AJM --title … --body '## Problem … ## Change … ## Done when …'` (≤1500 chars; the CLI and the API reject anything else; it lands in Building with the `session` label) and rename the branch. `render` refuses a branch without `<key>-<n>` (keys in `.claude/ticket-teams`).

**The Create PR link carries the full PR template (CORE-188).** `pr-body.mjs` fills Summary, Type of change, Changes, Testing (`verify`), Compliance, Rollback and Related; GitHub skips the template whenever a `body=` is passed, so never hand over a bare compare URL. CI's `pr-description` job fails a PR whose Summary is empty.

**Always full (CORE-278, Łukasz 2026-11-29).** Every task gets the full Artifact with a before/after view, whatever it touches; the light handover is retired (`change_shape` always returns `full`) and the D5 rule needs an `artifact` link to reach Needs Review anyway. UI → real before/after screenshots; non-UI → the `beforeAfter` table or a labeled mockup. The before/after text also goes into the card's own field (CORE-300): `pnpm board move <KEY> needs_review --before-after "<lines>"`; the work item dialog shows it, in addition to the page, never instead of it.

**Before/after is on the card (CORE-247).** Every handover, full or light, states what changed as text: `beforeAfter` rows, or the `before` + `after` shorthand, or `added` for a new element. `build.mjs` refuses without it and puts the lines into the board comment, so Łukasz reads them on the ticket without opening the page.

**Spend one pass, not five (CORE-247).** Every extra command in the handover re-reads the whole context. Render once, after the push; publish at most twice (the page, then the page with its own URL); `build.mjs` warns from the third render on. Take before/after screenshots once and look at each at most once. CI: one background `node infrastructure/scripts/ci-wait.mjs --branch <b> --sha <sha>` per push (the post-push hook prints it); never poll `gh run` or `ci-status` in a loop and never start a second wait for the same commit.

**TDD is the first rule of every Artifact (Łukasz, 2026-09-28, CORE-44).** The acceptance criteria become failing tests before the code, `verify` mirrors them, and `testCoverageMap` points at them. Anything a test settles is **not** a question for Łukasz: decide it, prove it with the test, and list it in `defaults`.

**Merge gate before handover (CORE-291).** Run `/code-review` on the branch diff and fix its findings before the push. Then list the open code-scanning alerts (`gh api "repos/lukasz512/NeoSleep/code-scanning/alerts?state=open" --jq '.[] | "\(.number) \(.rule.id) \(.most_recent_instance.location.path)"'`) in the Artifact; any new alert on a file this branch touched is fixed or named in "Needs your decision". Never dismiss an alert without a written reason.

## Step 1 — Write the content JSON (the only judgment part)

Save it to the session scratchpad (not the repo), for example `<scratchpad>/artifact-content.json`:

```json
{
  "title": "NEO-47 Patient Write Scope",
  "headline": "Editing or deleting a patient now respects the same territory limits as viewing one",
  "summary": "Two sentences, plain language, what changed for the user and why it matters.",
  "prTitle": "Territory-scope patient update and delete",
  "kind": "security fix",
  "area": "apps/api",
  "decisions": [{
    "id": "D1", "short": "Retry in dialogs", "text": "Show Retry in form dialogs too?",
    "before": "Today a failed save in a dialog shows only an error.",
    "after": "After: the dialog offers a Retry button.",
    "options": [
      {"kind": "yes", "label": "Yes, everywhere"},
      {"kind": "no", "label": "Lists only", "recommended": true},
      {"kind": "more", "label": "Retry + keep the draft", "expert": "UX", "detail": "The draft survives the failed save."}
    ]
  }],
  "decisionsUi": {"title": "Needs your decision", "send": "Send to Claude"},
  "defaults": [{"text": "Empty list shows the empty state, not an error", "test": "PatientsView.spec › empty state"}],
  "beforeAfter": {
    "caption": "Example: a rep who only covers <b>MX</b> acts on a patient in <b>PL</b>.",
    "columns": ["Action", "Before", "After"],
    "rows": [
      ["Edit patient (<code>PATCH /patient/:id</code>)", {"status": "hole", "text": "200 · allowed"}, {"status": "deny", "text": "403"}],
      ["Edit own-territory patient", {"status": "allow", "text": "200"}, {"status": "allow", "text": "200", "note": "unchanged"}]
    ]
  },
  "images": [{"label": "Before", "src": "docs/worker-screenshots/NEO-9/before.png"}, {"label": "After", "src": "docs/worker-screenshots/NEO-9/after.png"}],
  "code": "short diff excerpt, optional",
  "notes": ["Scope notes, behavior changes, what was deliberately left out."],
  "runLocally": ["pnpm --filter @neo/email --filter @neo/documents build", "cd apps/api && pnpm test src/commands/patient.spec.ts"],
  "runNote": "How to see it in the running app.",
  "verify": ["One line per acceptance criterion — mirrors the ticket 1:1."],
  "verifyNote": "Where the evidence is (e.g. 'the deny tests fail on the old code').",
  "rollback": "Only when a plain revert isn't enough (migration, partner state, secrets) — else derived.",
  "hoisting": "platform",
  "testCoverageMap": [{"ac": "…", "tests": ["file › test name"]}],  // the light handover also stores it on the board card as ac_map (status pass), CORE-329
  "visualComparison": "Only when UI changed: what before/after evidence exists.",
  "mobileComparison": "Only when UI changed: what the 390 px phone screenshot (in images, labeled Phone) shows. Web and phone ship together, always.",
  "uxReview": "Only when UI changed: one-sentence verdict of the /ux review (destructive red only on the destructive action, Cancel/No neutral, order, labels, touch targets, states, sibling consistency)."
}
```

Rules for the content:
- **Hard limits, enforced by `render`** (it fails, listing what's too long): headline ≤ 110 chars, summary ≤ 2 sentences and ≤ 320 chars, prTitle ≤ 80, decisions ≤ 5 questions, notes ≤ 4 × 220, verify ≤ 8 × 160. Cut words, never split one thought over more items to fit.
- **summary** — what changed for the user and why it matters, written for Łukasz (smart non-specialist), no file lists, no process narration.
- **decisions**: only what a test can't settle, max 5. Each one is **3 buttons**, same contract as `/decision-form` (`../decision-form/decisions.mjs`): `yes` · `no` · `more`. `more` is an expanded variant with the `expert` who recommends it and a `detail` line, and exactly one option is `recommended`. Every question also needs `before` + `after` (what is true now / after the answer, ≤ 300 chars; CORE-275). Plain strings are rejected. Risks and skipped steps go in `notes`. Omit the key when there's nothing to decide. His click comes back as a `[decision-form]` comment (see decision-form Step 4).
- **live** (optional, CORE-693): a working demo on the page, e.g. a dictation widget. `"live": {"title": "...", "file": "demo.html", "capabilities": {"sample": {}}}` (or `html`/`css`/`script` inline). `file` is cut into style, body and script; the css is scoped to the demo box (`:root`/`body` become the box). The page still comes from the template, so it keeps the built-by marker, brand header and links; the guard hook is unchanged. `render` prints the `capabilities` to pass on publish (load `artifact-capabilities` first). Tests: `live.test.mjs`.
- **defaults**: `[{text, test}]`, the choices you made without asking because a test proves them.
- **Before/after is mandatory.** Backend-only → `beforeAfter` behavior table (request → status per role/territory; `hole` = the bug, `deny`/`allow` = correct). UI (`.vue/.css/.scss` changed) → real screenshots in `images` (the script refuses to render without them), or `mockupHtml` clearly labeled as a mockup when no live render is possible. Real PWA screenshots without a DB: see memory `feedback-always-worktree-always-artifact` (vite + Playwright with `/api/v1/` stubbed).
- **verify** mirrors the acceptance criteria 1:1.
- Everything else (ticket, branch, changed files, Create PR URL, the links — board card, VS Code session (and the Artifact URL in the board comment) — `claude --resume`, git checkout line) is filled in by the script — don't write it.

## Step 2 — Render

```bash
node .claude/skills/ship-artifact/build.mjs render <scratchpad>/artifact-content.json
```

Prints the page path and a ready board comment (summary + the 3 links + PR). The page itself has no Artifact button (it would link to itself, NEO-91); the Artifact URL goes into the board comment and the index. The page opens with the neoCRM brand band (NeoSleep palette + mark until neoCRM has its own kit). Render **after** `git push` so the Create PR button is live; before the push it shows a dashed "PR link after push" placeholder (fine for a mid-session preview, not for handover).

## Step 3 — Publish

`Artifact` tool with the printed page path (`icon` on first publish only, one-sentence `description`). With `decisions`, also pass `capabilities: {"comments": {}}` so "Send to Claude" works, and check that the session watches it with auto-replies armed. Re-render + republish the same path to update — same URL.

## Step 4 — Board (ticket branches only)

**Shortcut (CORE-747):** once pushed, `pnpm board ship <KEY> --url <artifact url> --pr <PR or compare url> --comment "<text>" [--before-after "…"]` runs steps 4.1–4.3 and 5 (finalize) in order and stops at the first failure. The Change Index row (5b) and `board close` stay separate.

1. `pnpm board link <KEY> --kind artifact --url <artifact url> --title "Artifact v<N>: <title>"` (<N> = the version `render` prints; a repeated URL is ignored, safe to repeat); once pushed also `--kind pr --url <PR or compare url>`.
2. `pnpm board comment <KEY> "<the text Step 2 printed, <ARTIFACT_URL> replaced>"`. A refresh adds a short new comment (the history is append-only).
3. Once pushed: `pnpm board branch <KEY> <branch>` and `pnpm board move <KEY> needs_review`. **Never** Done/closed — the session token can't, and closing is Łukasz's call ([[feedback-dont-ship-open-questions-as-done]]). If the ticket still has an unresolved item from the original ask, leave the status and put it in `decisions`.

## Step 5 — Marker

```bash
node .claude/skills/ship-artifact/build.mjs finalize --url <artifact url> --board-linked --board-commented --board-status needs_review
```

Only pass the flags for what you actually did.

**Close it before the merge (CORE-497).** Right after the ticket is in needs_review, run these as separate, simple commands (no `&&`, `;` or `$(…)`, so they are not blocked as compound):

```bash
node infrastructure/scripts/red-on-base.mjs <TICKET>
node infrastructure/scripts/review-evidence.mjs <TICKET>   # after /code-review and its fixes (CORE-530)
node infrastructure/scripts/board.mjs close <TICKET>
```

`red-on-base.mjs` runs the new tests on the old code and writes `redOnBase` itself; `review-evidence.mjs` writes `reviewed`/`openAlerts` (open code-scanning alerts on touched files only); `ci-wait.mjs` writes `testsGreen`/`ciGreen` when CI is green; `board move … needs_review` freezes the diff facts. Never type these into the marker by hand. With only the merge missing, `board close` marks the ticket ready-to-close and the post-merge verify closes it.

**Stale artifact:** if the branch has new commits since the Artifact was last published (`git log <artifact commit>..HEAD` is not empty), say so and republish before handing over; never hand over a page that predates the code.

## Step 5b — Change index (NEO-84)

`finalize` upserts this ticket's line in `.claude/local/artifact-index.json` (shared by all worktrees). Then:

```bash
node .claude/skills/ship-artifact/build.mjs index
```

It writes this ticket's row JSON and prints three steps (CORE-105 — the index page is a static shell over its Artifact database, so **never read or republish the page** for a ship):

1. `ArtifactData` `get` on the index URL, collection `changes`, doc id = the ticket (a few hundred bytes).
2. `ArtifactData` `set` with the printed `file_path`, plus `if_version` from step 1 when the row exists.
3. `node .claude/skills/ship-artifact/build.mjs index --published <index url>` — marks the marker `indexed`, which the quality gate checks.

A status change later (e.g. moved to Needs Review) is an `ArtifactData` `set` of the whole row with the new `status` and `updated` and the `if_version` from a `get` (CORE-497: a partial `update` of `{status, updated}` is rejected by the collection schema; read the row first). Only when `index-template.html` changes: `build.mjs index --page` and republish the page to the same URL with the capabilities it prints. `build.mjs index --all` emits import batches for an empty collection.

## Step 6 — Reply

Final message: outcome in ≤ 2 sentences + the Artifact link + anything from `decisions`. Nothing else — the rest lives in the Artifact.
