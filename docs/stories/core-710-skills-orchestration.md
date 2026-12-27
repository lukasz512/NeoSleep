## Refined User Story: Skills and agents orchestration

**Classification**: feature (dev workflow)
**Raw input**: "Dokończmy to i ustalmy lepsze używanie skilli. Musimy lepiej zorkiestrować agentów." (Łukasz, 2026-12-20, CORE-703 follow-up)

### As Łukasz, I want CRM sessions to load only CRM skills and the intake gate to route itself so that context stays small and hand-offs actually happen.

### Decisions (orchestration-r1, 2026-12-20)
- D1 video skills (remotion, minecraft, captions, cartoon) move to `~/.claude/skills`.
- D2 after `/enrich-user-story` the agent runs the next skills itself, including `/dev`.
- D3 five read-only lens agents run in parallel after enrich.
- D4 hard budget: 6000 chars total, 400 per description, name = folder.
- D5 audit on every skill change in CI (deterministic part; the LLM audit stays `/skill-auditor report-only`).

### Stakeholder Notes
- 👤 User: fewer wasted tokens, hand-offs without prompting.
- 🏢 Client: no tenant-facing effect.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: internal tooling.
- ⚖️ Compliance: no early flags.

### Acceptance Criteria
- [ ] AC1 A CRM session loads no video skill: none of remotion, captions, cartoon, minecraft is under `.claude/skills`.
- [ ] AC2 A skill description over 400 chars, a total over 6000, or a name that differs from its folder fails CI.
- [ ] AC3 The five lens agents exist, are named after their file and cannot edit (no Edit/Write/Bash).
- [ ] AC4 `/enrich-user-story` names all five lens agents and carries a routing table whose targets are real skills.

### Open Questions
none
