## Refined User Story: HTML decks: editor, import and PDF export (CORE-500 slice 2)

**Classification**: feature (new table `presentation_deck`, 3 routes, one editor dialog, admin-only)
**Raw input**: slice 2 of `docs/stories/core-500-html-deck-presenter.md`: AC4 (edit), AC5 (import the Artifact Slides deck), AC6 (PDF export).

### As an admin, I want to create, edit and import an HTML deck inside the app and export it to PDF, so that I change a deck without a designer and still hand out a PDF.

### Findings that shape the scope
- Presentations point at a file by URL and the repo has no file storage for them, so the deck source lives in a new tenant table `presentation_deck` and the presentation's `file_url` points at `/api/v1/presentation/<id>/deck.html` (the presenter already detects `.html`).
- Images are inlined as data URLs on import, so a deck is one self-contained document and the Artifact `/_blob/` images need no Storage copy. Cap: 8 MB per deck.
- PDF export uses the browser's print-to-PDF on a document with one 1920x1080 landscape page per slide (no server-side renderer, no new dependency).
- Slide HTML is still sanitized when parsed for showing (CORE-500 AC7), so a stored deck is never trusted as markup.

### Stakeholder Notes
- 👤 User: edit slide text and animations with a live preview, import what exists, hand out a PDF.
- 🏢 Client: decks change without a developer.
- 🩺 Patient: no direct effect.
- 🚀 NeoCRM/Platform: one table, tenant-scoped, no external storage.
- ⚖️ Compliance: writes are admin-only and audited (`audit_log` on create and save).

### Decided by default (a test proves each)
- Create needs a title and at least one `<section>`; an empty or slideless deck is a 400.
- A rep can read a deck to present it but cannot write one (403).
- The deck body is never part of the presentation list response.
- Multiple picked files are ordered by `deck.json`, else by name; a single finished `.html` is taken as is.

### Acceptance Criteria (each one becomes a tagged test, @CORE-519 ACn)
- [ ] AC4 Admin creates a deck in the app, sees the live preview, saves, and presents it; edits the slide HTML, saves, and the change shows in the presenter after a reload.
- [ ] AC5 Admin imports deck parts (deck.css, deck.json order, slide files, images) and the slides arrive in order with images inlined.
- [ ] AC6 Admin exports a deck to PDF: one landscape page per slide, fragments shown, no animation.

### Open Questions
- none (D1 to D3 decided 2026-12-14)

### Hand-off
→ this ticket (CORE-519). Next slices: CORE-520 (sync and remote), CORE-521 (seed MX deck).
