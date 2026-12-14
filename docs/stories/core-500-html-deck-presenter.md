## Refined User Story: HTML deck presenter with animations, fragments, speaker view and phone remote

**Classification**: feature (new slide format, renderer, editor, import, sync; admin-only like CORE-440)
**Raw input**: decks stored as HTML slides, editable inside the app, with CSS animations, click steps, fullscreen show (F), speaker mode (S). Prototype: `docs/prototypes/html-deck-presenter.html`, demo https://claude.ai/artifact/XD2njvhjaezP2YNs97WrAD

### As an admin (later: rep, KAM, MSL), I want decks stored as HTML slides that I can edit in the app, so that I present animated, editable content with notes and a second screen instead of a flat PDF.

### Findings that shape the scope
- `PresentationPresenter.vue` renders PDF pages (CORE-440). HTML slides need a second renderer behind the same slide tracker and rating, so time and rating keep working.
- Slide data model, approval and versions are CORE-441; this story builds on it and does not redo it.
- The existing Artifact Slides deck (`project/deck.json`, `deck.css`, `slides/*.html`) uses `/_blob/` images; import copies them into Storage.

### Stakeholder Notes
- 👤 User: animations and click steps, notes and timer on the laptop, phone as remote.
- 🏢 Client: edit a deck without a designer or re-export.
- 🩺 Patient: no direct effect.
- 🚀 NeoCRM/Platform: one HTML slide format for every tenant; PDF stays the fallback.
- ⚖️ Compliance: slide HTML is sanitized (no script, no external requests), shown in a sandboxed frame; approval flow stays CORE-441.

### Decided by default (a test proves each)
- Slide = `<section>` plus shared deck CSS; speaker notes in `<aside class="notes">`, never shown on the audience screen.
- Fragments reveal in order; Next advances a fragment first, then the slide; Back mirrors it.
- Time and 0-10 rating (CORE-440) work identically on HTML slides.
- Phone remote and the second window carry only slide index, fragment index and timer, not content.

### Acceptance Criteria (each one becomes a tagged test, @CORE-500 ACn)
- [ ] AC1 Admin opens an HTML deck, steps through slides and fragments with keys or taps, CSS animations play, and the time per slide is counted.
- [ ] AC2 F opens the audience show fullscreen; S opens speaker mode with notes, next slide and timer.
- [ ] AC7: Script or external URLs in slide HTML are stripped; a non-admin gets 403 and no entry.
### Follow-up slices (own tickets, own stories)
- AC3 Speaker window and audience window stay in sync, and a phone opened from a QR code can advance and go back.
- AC4 Admin edits slide HTML and editable values in the app; the change shows in the presenter after save and survives a reload.
- AC5 Admin imports the Artifact Slides deck; slides and images arrive and render.
- AC6 Admin exports a deck to PDF.
- AC8 The MX deck is seeded in the tenant schema and tenants cannot read each other's decks (real DB).


### Open Questions
- none (D1 to D3 decided 2026-12-14)

### Hand-off
This ticket is the renderer slice (AC1, AC2, AC7); the rest follow in their own tickets.
→ `/dev feat html-deck-presenter` (this ticket), sliced: model (CORE-441) → renderer → editor → import/export → sync/remote.
