## Refined User Story: Work board filters keep the URL in step without racing (CORE-336)

**Classification**: feature
**Raw input**: "fix it and do it properly this time, refactor that whole part" (after the CORE-219 label test failed in CI)

### As a platform staff member using the work board, I want my team, label, session and sort filters to stay in the URL exactly as I last set them, so that a reload or a shared link shows the same board.

### Stakeholder Notes
- 👤 User: a quick sequence of filter changes ends with the last one in the URL, never an older one.
- 🏢 Client: no effect.
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: the URL state lives in one composable, so no view races `router.replace` any more.
- ⚖️ Compliance: no early flags.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria (testable)
- [ ] AC1: Opening the board with filters in the URL shows those filters.
- [ ] AC2: Several quick filter changes leave the last one in the URL and keep other keys such as the open item.
- [ ] AC3: Direct query writes (open or close an item) are applied in the order they were made.

### Open Questions
- none

### Hand-off
→ `/dev feat core-336`
