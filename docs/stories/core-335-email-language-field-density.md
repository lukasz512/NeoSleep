## Refined User Story: Email language control matches the form fields (CORE-335)

**Classification**: feature
**Raw input**: "Why is this input thinner than before? How did it pass the tests? The app must be consistent. Make it a language-picker icon next to Duration at col-6."

### As a rep or admin booking an appointment, I want the mail-language control to look and size like the fields around it, beside Length, so that the form reads as one consistent grammar.

### Stakeholder Notes
- 👤 User: the control sits in the Length row at half width, same height as its neighbour, with a globe icon, flag and language name.
- 🏢 Client: consistent UI is part of the product quality they license.
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: a density guard stops any form from shipping a thinner control again.
- ⚖️ Compliance: no early flags.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria (testable)
- [ ] AC1: In the appointment dialog the mail-language control sits in the same row as Length, at half width, and is as tall as the Length field.
- [ ] AC2: The control shows the globe icon, the flag and the language name.
- [ ] AC3: No .vue file mixes Vuetify field densities unless listed with a reason (static guard).
- [ ] AC4: The chosen language is still sent as `body.language` when the appointment is saved.

### Open Questions
- none

### Hand-off
→ `/dev feat core-335`
