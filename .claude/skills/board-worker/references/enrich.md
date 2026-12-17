### 5. Enrich
Run `/enrich-user-story` against the ticket's title + description. If it surfaces Open Questions, sort them first (CORE-505):
- **A test can settle it** (behavior, edge case, validation, default, UI state): pick the default, write the failing test first, list it under `defaults` in the decision form. Not a question.
- **Product / business / legal / priority call** (max 5): this is a real question. Do not stop with `Blocked:`.

For real questions, run `/decision-form` (one `questions.json` in the scratchpad, one recommended option each, a named `expert`). Then:
- **Single path regardless of the answers** (the answers only tune details): continue on the recommended defaults, and say so at the top of the form ("the branch assumes the recommended options").
- **The answers change what gets built**: do not implement. Publish the form with capabilities `{"comments": {}}`, link it on the card (`kind: artifact`), comment `Decision needed: <form link>` (not `Blocked:`), add the label `needs-decision` if the agent may write labels, otherwise put it in the first comment line, and leave the card in `building` with a clean working tree.
- **Pick-up**: a card whose latest comment starts with `[decision-form]` is read first on the next run. Apply the answers, then continue from step 5 with no open questions left.

Compliance-sensitive scope (step 4) and self-check failures (step 8) are not affected: they stay `Blocked:`.

If classified `trivial` or `feature` with no blocking open questions, proceed. For `feature`, save the Refined User Story to `docs/stories/` as the skill normally requires.

**Platform vs. client line (mandatory, `feature`-classified tickets only).** Add one explicit line to the saved story doc, under the 🚀 NeoCRM/Platform stakeholder note: is this change generalizable to any white-label tenant (`platform`), or specific to the current tenant (`client:<slug>`, name it)? This is not a new lens — it sharpens the lens that already exists there into a literal, non-skippable statement instead of optional prose, since this platform is white-label and a change that quietly bakes in one tenant's assumptions is easy to miss otherwise. This value is what the completion Artifact's marker file records as `hoisting`.

**Ambiguity check.** If the ticket's implementation isn't an obvious single path — a new entity/schema shape, more than one reasonable UI pattern, a data-modeling choice with real trade-offs — invoke `/arch assess [feature]` yourself and follow [_contracts/arch→board-worker.md](../../_contracts/arch→board-worker.md). Arch's verdict (`single-path` or `ambiguous`) is what Step 6.5 below keys off. If arch itself is unsure, treat it as `ambiguous` — same safe-default posture arch already applies to itself ("ask, don't assume"). Skip this check entirely for straightforward tickets (a new field, a UI tweak, a bug fix) — invoking arch on every ticket regardless of need would just slow down the obvious cases for no benefit.

