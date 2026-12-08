## Refined User Story: Autocompact window with room to work

**Classification**: config — Claude Code session settings and the context-guard hook; no tenant, patient or data impact.
**Raw input**: "autocompact thrashing message too often; find the golden mean" (Łukasz, 2026-12-08, CORE-426)

### As Łukasz working in a Claude Code session, I want enough room after each compact so that the "context refilled within 3 turns" warning stops interrupting work.

### Context
Baseline context is ~49k (CORE-399). A 140k window compacts near ~115k, leaving ~55-65k, which a few big reads refill. The old hard stop at 150k never fired because compaction came first.

### Acceptance Criteria
- [ ] The auto-compact window in `.claude/settings.json` is 200000.
- [ ] The context guard is silent below 150k and warns once above it.
- [ ] The context guard hard-stops once above 185k, after the warning.
