## Refined User Story: Round smiling mascot scenes (stage 2 of 3)

**Classification**: feature
**Raw input**: Replace the single icons in empty, no-results, error and loading states with one round, smiling, calmly breathing character in animated scenes, shared by all apps (PWA first). Look chosen in the "Okragly usmiech" design: light look, full colour on errors.

### As a field rep or doctor, I want empty and error screens to show one friendly character so that the app feels calm and finished instead of broken

### Stakeholder Notes
- User: sees the same friendly character in every list, record panel and error; no wall of text.
- Client: white-label look comes from theme colours, so the character follows the tenant primary colour.
- Patient: no downstream patient effect.
- NeoCRM/Platform: one shared component in packages/ui (AppMascot), reused later by stage 3 (404/500 pages, CORE-568).
- Compliance: no early flags.

### Medical-Industry Trend Check
- n/a: internal UI change.

### Acceptance Criteria
- [ ] AC1: A user filters a list down to nothing: the no-results state shows the smiling character with a magnifier and question marks, and the clear-filters button still works.
- [ ] AC2: A user opens a list with no records: the empty state shows the waving character with a plus badge, and the add button still works.
- [ ] AC3: A user hits a load error: the error state shows the character in full colour (filled), with the refresh and report actions; offline errors show the unplugged scene.
- [ ] AC4: Every state breathes gently (one shared animation) and the character blinks; a user with reduced motion switched on sees the still picture.
- [ ] AC5: The character follows the tenant theme (primary colour) in light and dark, and is hidden from screen readers (the title and subtitle carry the meaning).
- [ ] AC6: The big scene is used on full screens and lists; a mini variant fits small panels and tables without changing the state component API.

### Decided by default (test proves it)
- Light look for empty and no-results, full colour for error and offline.
- Colours come from theme variables only; no extra colours.
- Loading keeps the stage 1 skeleton; the loading scene exists for stage 3 and the mini variant.
