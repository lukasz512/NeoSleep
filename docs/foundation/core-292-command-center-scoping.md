## Refined User Story: Command center (search + AI + voice), phase 2 of CORE-292

**Classification**: feature (epic, split into stages below)
**Raw input**: The global search is not finished. Start with a magnifier icon only, but make it clearly smart (AI underneath): a 2 s AI animation after the app entry animation, the keyboard shortcut visible only inside the opened palette. Results presentation is weak and must grow into the app's command center, later with voice transcription.

### As a staff user, I want one magnifier that finds records, answers questions about my data and takes dictation, so that I stop hunting through menus.

### Decisions (Łukasz, round command-center-r1, 2026-12-04, all "more" variants)
- D1 AI hint: 2 s animation once per login session, after the shell entrance; a subtle "breath" after 30 s of idle.
- D2 AI data access: read-only through server-side tools; the model gets results without PII (names and contacts are filled in by our server); admin only at first, other roles after a legal review. Scope = role + territory, as on the list pages.
- D3 Actions: deterministic shortcuts under results ("Book a visit", "Send link"); no AI-executed commands.
- D4 Layout: small palette that grows into a large panel (results, conversation, voice); phone = full-screen sheet.
- D5 Voice: push-to-talk, transcription in our API, audio deleted after transcription, text only is stored, PL and es-MX.

### Decided by default (a test proves each)
- Idle state is the icon only on every breakpoint; the shortcut chip lives inside the dialog.
- Breath: idle counted across the whole app, max one breath per 5 minutes, off under `prefers-reduced-motion` (like the intro).
- Reps and managers keep today's behavior: no AI entry in the DOM (`canUseAi`); nothing changes for them until the legal review.
- The microphone asks for permission only on the first press.
- Audio never touches logs, audit or disk; audit stores duration and language, never text.

### Stages (one ticket each)
1. **Trigger and intro**: icon-only trigger, 2 s AI animation after the shell entrance, idle breath, shortcut chip inside the palette.
2. **Rich results**: result cards (status, next visit), shortcut actions, empty and recent states, panel growth animation.
3. **AI with data (admin)**: server-side read tools, PII-free model context, answer cards with links to records.
4. **Voice**: push-to-talk, streaming transcription endpoint, live text, PL and es-MX.
5. **Other roles**: after the legal review.

### Criteria per stage (ACs move into each build ticket's story)
- [ ] AC1 Idle trigger shows only the icon; no text and no shortcut in the DOM until the palette is open.
- [ ] AC2 The AI animation runs 2 s once per login session, after the shell entrance, and not at all under reduced motion.
- [ ] AC3 After 30 s of app-wide idle one breath plays; never more than one per 5 minutes.
- [ ] AC4 Result cards respect role and territory: `/search` stays a subset of the list endpoints.
- [ ] AC5 Shortcut actions appear only for roles allowed to perform them and call the existing endpoints.
- [ ] AC6 The palette grows into the large panel on an AI question; on phone it is a full-screen sheet; focus and Esc behave as today.
- [ ] AC7 The AI model request never contains patient names, emails or phones (asserted on the outgoing payload).
- [ ] AC8 AI data answers work for admin only; rep and manager get no AI entry and the API returns 403.
- [ ] AC9 Audio is not persisted anywhere after transcription; only text is returned.
- [ ] AC10 Transcription works for PL and es-MX; the mic asks for permission on first press only.
- [ ] AC11 i18n parity en/pl/mx; no `v-html`.

### Open Questions
- Legal review of sending de-identified patient data to the model (blocks stage 5, not stages 1-4).
- Transcription engine and its data-processing agreement (decide at stage 4).

### Hand-off
Stage 1 first: `/dev feat command-center-trigger-intro` (TDD: component spec, then e2e). Tickets per stage on the board, team CORE.
