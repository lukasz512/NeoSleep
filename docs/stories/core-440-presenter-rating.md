## Refined User Story: Presenter with hidden slide rating, time per slide and visit summary

**Classification**: feature (new table, new route, new view behaviour, admin-only for now)
**Raw input**: "Jeżeli rep na tym slajdzie przejedzie na samej górze, daje 10 punktów, na dole 0. Doktor nie widzi tej miarki." Plus quick config in the page counter (skip, reorder, merge slides) and a summary with time and satisfaction per slide. Mockups: https://claude.ai/artifact/Qg2r1er36RDaZZtGJsdPSi

### As an admin (later: rep, KAM, MSL), I want to present a deck, rate each slide with a silent vertical swipe and see time and satisfaction per slide afterwards, so that I learn what the doctor cared about without the doctor noticing.

### Findings that shape the scope
- Today `PresentationViewer.vue` shows a PDF or PPTX in an iframe. Nothing inside an iframe can be timed or rated per slide, so slice 1 renders PDF pages itself with `pdfjs-dist` (already a dependency). PPTX stays on the old viewer, with no rating.
- `encounter_presentation.slide_views` exists but nothing writes it, and it needs an encounter. An admin demo has no encounter, so slice 1 adds `presentation_showing` with an optional `encounter_id`.
- Slides as editable data, approval, versions: CORE-441. Thank-you email: CORE-442. Auto-notes: CORE-443.

### Stakeholder Notes
- 👤 User: the rep gets feedback per slide with zero extra taps in front of the doctor.
- 🏢 Client: engagement data per slide (CLM-lite) without a Veeva licence.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: generic showing table, tenant-driven, reusable for every deck and tenant.
- ⚖️ Compliance: ratings are about slides, not about a named person, and the doctor is not told they are captured. Needs a legal look before reps use it with HCPs (LFPDPPP / GDPR: is a hidden reaction signal personal data once tied to an encounter?). Admin-only until then.

### Medical-Industry Trend Check
- Veeva CLM tracks time and reactions per slide (vendor material, directional). Hidden gesture rating is our own variant.

### Decided by default (a test proves each)
- Rating is an integer 0 to 10. Position maps top = 10, bottom = 0, rounded. A slide never rated has `rating: null`, not 0.
- The last rating for a slide wins. Time is the sum of the time the slide was on screen, in seconds.
- The doctor view draws nothing for the gesture. A haptic tick is used where the browser supports it.
- Language and theme come from the app. No language or theme control in the presenter.
- Skipping or reordering in quick config changes this showing only, never the stored deck.

### Acceptance Criteria (each one becomes a tagged test, @CORE-440 ACn)
- [ ] AC1 Admin opens a PDF presentation in present mode, moves between pages, and the time on each page is counted.
- [ ] AC2 Admin drags vertically on a page, releases near the top and that page gets 10, near the bottom and it gets 0. Nothing about it is visible on screen.
- [ ] AC3 Admin closes the presentation and a summary shows time and rating per page and the average, still there after a reload.
- [ ] AC4 The footer counter has a small dot. Tapping it opens quick config where the admin skips, reorders pages for this showing, and the presenter follows it.
- [ ] AC5 A user who is not an admin cannot start or read a showing (API returns 403) and the app hides the entry.
- [ ] AC6 The showing is saved in the tenant schema (real DB), and another tenant cannot read it.

### Open Questions
- Legal: hidden rating of a doctor's reaction. Not blocking slice 1 (admin-only), blocking rollout to reps.

### Hand-off
→ `/dev feat presenter-rating` (this ticket), then `/perspective legal` before reps get it.
