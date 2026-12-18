## Refined User Story: Global search polish

**Classification**: feature (UI polish, no backend, no schema change).
**Raw input**: "pwa search with AI: sparkle must be visible after login, show recent searches instead of many pages, glow while searching, X clears first, centered empty state" (Łukasz, NEO-309). Decisions D1-D5 answered in the Artifact.

### As a rep or admin, I want the search to remember what I opened and to show it is working, so that I reopen a patient in one tap and never wonder whether a search is running.

### Decisions (locked, 2026-12-08)
1. D1 3 recents + 1 pinned item (pin icon on a recent row).
2. D2 3 page shortcuts under the recents ("Go to"), following the role's visible nav.
3. D3 history on this device only, visible "Clear" button, wiped on logout.
4. D4 saved only when a result is picked, one entry per name, newest first.
5. D5 the magnifier sparkle plays once after login, no idle repeats.

### Acceptance Criteria
- AC1 The sparkle plays once per login session after the shell entrance, never repeats while idle.
- AC2 The empty palette shows up to 3 recents plus 1 pinned, then 3 page shortcuts.
- AC3 Picking a result saves it: one entry per name, newest first, device-only, wiped on logout; "Clear" empties it.
- AC4 A recent row can be pinned and unpinned; the pinned one stays on top.
- AC5 While searching there is no "Searching…" text, only the dim glow level.
- AC6 Result rows rise in one after another (staggered).
- AC7 The X clears the text first and closes only when the field is empty.
- AC8 No results shows a centered empty state with an "Ask NeoSleep AI" button.
- AC9 The glow has three levels: start, search, AI.

### Stakeholder Notes
- 👤 User: faster return to the last patients; calmer feedback while loading.
- 🏢 Client: none.
- 🩺 Patient: names are kept on the device only, wiped at logout, with a visible Clear button.
- 🚀 Platform: no API change.
- ⚖️ Compliance: patient names in local storage are personal data; device-only, logout wipe and Clear cover it.
