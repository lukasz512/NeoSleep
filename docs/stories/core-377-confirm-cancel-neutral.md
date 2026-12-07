## Refined User Story: Cancel is never red on a confirm dialog (CORE-377)

**Classification**: bugfix
**Raw input**: "Why is Cancel red? Why don't you follow good UX? Add a hook step that checks the UX of a change when it needs it."

### As a rep or admin confirming a delete, I want only the destructive action to look destructive, so that I do not read Cancel as the dangerous button.

### Stakeholder Notes
- 👤 User: red marks the action that destroys; Cancel is a quiet grey text button.
- 🏢 Client: consistent, predictable dialogs.
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: AppConfirmDialog default becomes neutral; a guard and a UX-review gate stop a repeat.
- ⚖️ Compliance: no early flags.

### Acceptance Criteria (testable)
- [ ] AC1: Cancel/No on a confirm dialog is never red; AppConfirmDialog's secondary button defaults to neutral and no usage paints a Cancel/No red (static guard).
- [ ] AC2: The quality gate blocks a UI change whose artifact marker has no `uxReview` verdict.

### Open Questions
- none

### Hand-off
→ `/dev fix core-377`
