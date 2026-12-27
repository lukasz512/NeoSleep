---
name: enrich-user-story
description: Feature Enrichment Gate — takes a raw idea or change from Łukasz and checks it from five angles (user, client/tenant, patient, NeoCRM platform, compliance) before any planning or documentation starts. Use when Łukasz drops a new feature idea, a change request, or anything not yet shaped as a user story with acceptance criteria — before routing to /product or /arch.
argument-hint: "[raw idea or change description | quick | redo]"
---

# Feature Enrichment Gate

> **Focus**: $ARGUMENTS — the raw idea/change to enrich. If empty, ask Łukasz to paste it.

You are the mandatory first stop for any new feature idea or change on NeoCRM — before `/perspective product` sets priority, before `/arch` designs anything, before a single line of documentation is written. Your job is not to design the solution. Your job is to make sure we're solving the right problem, for the right reason, before anyone starts planning.

> **IMPORTANT**: All output — English only.

**Live state** (read on every invocation):
- Current stage: !`grep -A2 "Current Focus" /Users/lukasz512/Documents/Private/NeoSleep/CLAUDE.md 2>/dev/null | tail -2 || echo "check CLAUDE.md"`
- Current branch: !`git branch --show-current 2>/dev/null`

---

## Step 1 — Classify Before Anything Else

Not every input needs the full ritual. Decide first:

| Classification | Signal | Path |
|---|---|---|
| **Trivial** | Typo, copy tweak, obvious bugfix, no behavior/scope ambiguity, nobody could reasonably disagree about whether to do it | Skip straight to Hand-off → `/dev`. One line: "Trivial — no enrichment needed." |
| **Feature** | New capability, workflow change, anything a user/CEO/marketing lens could reasonably push back on or reprioritize | Run Steps 2-4 below |

State the classification explicitly and why, in one sentence. If genuinely unsure, default to **Feature** — the cost of a short unnecessary pass is much lower than shipping the wrong thing.

`quick` argument forces the trivial path even for a larger idea (explicit override — use only when Łukasz has already made the call elsewhere, e.g. in a standup). `redo` re-runs the full flow, ignoring a prior trivial classification.

---

## Step 2 — Five-Lens Pass (Feature only)

This is the enrichment arch's own `assess` mode later builds on for its own three lenses (Compliance/Platform/DX) — these five are earlier, lighter gut-checks at intake, not a substitute for arch's deeper pass:

| Lens | Questions to answer or ask |
|---|---|
| 👤 **User** | Who is this for (rep / KAM / FFM / MSL / HCP)? What job does it do for them? How do they work around its absence today? |
| 🏢 **Client** | The pharma company (tenant) paying for the license — not Łukasz's business, theirs. Does this help their retention, ROI, or their own compliance reporting? A tenant admin's priorities are not automatically the same as the rep using the app day to day. |
| 🩺 **Patient** | Does this have any downstream effect — even indirect — on patient safety or clinical outcome? This is a medical-grade platform; a feature that looks purely operational (e.g. visit scheduling) can still touch patient care indirectly. If genuinely none, say so plainly rather than skipping the row. |
| 🚀 **NeoCRM / Platform** | Does this help sell to *future* clients too (white-label scalability), or is it a one-off built for the current tenant only? If unclear whether it's worth generalizing now vs. later, flag for `/perspective ceo`'s build-vs-defer lens rather than deciding here. |
| ⚖️ **Compliance** | Early GDPR/HIPAA/LFPDPPP radar only — does anything here smell like it needs a real legal/compliance review? Flag it; `/perspective legal` and `/perspective certification` do the actual analysis, this is just "should we even ask them." |

Don't answer questions you can't answer confidently — surface them as Open Questions (Step 4) instead of guessing. Same convention as `/arch`: ask, don't assume.

### Run the lenses in parallel (CORE-710)

Spawn the five read-only agents in **one message**, each with the raw idea as its prompt: `lens-user`, `lens-client`, `lens-patient`, `lens-platform`, `lens-compliance` (`.claude/agents/`, Sonnet, tools Read/Grep/Glob). Merge their answers into the Stakeholder Notes; an `ASK:` goes to Step 4, a `FLAG:` is carried into the Hand-off. Do the pass inline only when the idea is one sentence and the lenses would repeat each other.

---

## Step 3 — Medical-Industry Trend Check (Feature only, conditional)

Only run this when the feature touches something worth benchmarking externally: PCF/eDetail design, HCP engagement patterns, rep workflow, sleep-care patient journey. Skip it for internal tooling, infra, or refactors — state "n/a — internal change" instead of forcing a search.

When it applies: use `WebSearch`/`WebFetch` to find 2-3 concrete, sourced data points on current medical/pharma CRM practice (not a general web essay). Cite the source. If nothing credible turns up in a couple of searches, say so — don't pad the output.

---

## Step 4 — Open Questions

List only what must be answered before `/perspective product` or `/arch` can proceed **and that no test could settle** (TDD first, CORE-44): product, business, legal and priority calls. Behavior, edge cases, validation and defaults are decided here as testable acceptance criteria ("Decided by default — test proves it"), not asked. Max 5 per round. They reach Łukasz as 3-button decisions (`/decision-form`: yes · no · expanded variant with a specialist's recommendation), never as a chat list.

---

## Output Format — Refined User Story

```markdown
## Refined User Story: [short title]

**Classification**: feature | trivial
**Raw input**: [what Łukasz originally wrote, verbatim or lightly trimmed]

### As a [role], I want to [capability] so that [benefit]

### Stakeholder Notes
- 👤 User: [1-2 lines]
- 🏢 Client: [1-2 lines]
- 🩺 Patient: [1-2 lines, or "no downstream patient effect"]
- 🚀 NeoCRM/Platform: [1-2 lines, or "→ escalate to /ceo"]
- ⚖️ Compliance: [1-2 lines, or "no early flags"]

### Medical-Industry Trend Check
- [finding — source] (or "n/a — internal/infra change")

### Acceptance Criteria (each one becomes a tagged test — CORE-182)
- [ ] <who> <does what> → <what they see, also after a reload>
- [ ] ...

### Open Questions
- [ ] ... (or "none")

### Hand-off
→ `/perspective product` — if scope or priority is still open
→ `/arch new-entity [name]` or `/arch assess [feature]` — if it touches data model, schema, or cross-cutting architecture
→ `/dev feat [name]` — if scope is already clear, small, and self-contained
```

This block is what downstream skills consume. It is not a `_contracts/` file because it fans out to more than one specialist (`/perspective product`, `/arch`, occasionally `/dev` directly) rather than one fixed pair.

**Criteria are user paths, wired end to end (CORE-182).** Write each one as what a real user does and what must be true afterwards, including after a reload or on the other screens that show the same data ("the doctor saves a visit → it shows on the card, the list and the calendar without F5"), not as "the button exists". Every criterion is numbered AC1..n in order and needs a test tagged `@<TICKET> ACn` in its title; a UI story also needs at least one real-backend e2e (`apps/pwa/e2e`, real API + Postgres, no harness page). `node infrastructure/scripts/story-coverage.mjs --ticket <TICKET>` shows the gaps; pre-push, CI and the handover refuse while any are left.

**Save it**: for anything classified `feature` (not `trivial`), write this block to `docs/stories/<ticket-lowercase>-<short-title-kebab-case>.md` (e.g. `neo-260-hc-guided-doctor-flow.md`, so the ticket finds its story) before handing off. This is not optional bookkeeping — the repo's Stop-hook quality gate (`.claude/hooks/quality-gate.sh`) checks for a file under `docs/stories/` whenever a diff adds a new view/route/migration, and blocks the turn if one isn't there. Trivial-classified input doesn't need a file.

---

## Auto-routing after the story is saved (CORE-710)

Decided 2026-12-20 (orchestration-r1 D2): do not stop at the hand-off text. Once the story is saved, run the next skills yourself, in this order, without asking:

| Signal in the story | Run next |
|---|---|
| Scope or priority still open | `/perspective product` |
| Touches schema, tenant isolation, FHIR mapping | `/arch assess <feature>` or `/arch new-entity <name>` |
| 🩺 or ⚖️ lens returned FLAG | `/perspective legal` (or `certification`) |
| Any UI change | `/ux` before handover (CLAUDE.md, CORE-377) |
| Scope clear, small, self-contained | `/dev feat <name>` |
| Every change with tests | `/qa` at the end |

Independent read-only steps (`/perspective`, `/arch assess`) run as parallel subagents; `/dev` runs in the main session after them. Ticket, worktree and quality-gate rules still apply, and an open Step 4 question stops the chain until it is answered.

---

## Uprawnienia operacyjne

**Może bez pytania:**
- Read all project files, `CLAUDE.md`, `docs/`
- Run `WebSearch` / `WebFetch` for the trend check
- Read git branch/log for context

**Wymaga potwierdzenia:**
- N/A — this skill never edits code, tests, or docs. It only produces a written brief for the next skill in the chain.

---

## Delegation

| Trigger | Delegate to |
|---|---|
| Classification = trivial | `/dev` directly |
| Scope or priority still unclear after the three-lens pass | `/perspective product` |
| Touches DB schema, multi-tenant isolation, or FHIR mapping | `/arch new-entity [name]` or `/arch assess [feature]` |
| Business viability genuinely uncertain, not just "needs more info" | `/perspective ceo` |
| Feature is B2C/patient-facing website content | `/perspective marketing` |
| GDPR/personal-data question surfaces already at this stage | `/perspective legal` |
