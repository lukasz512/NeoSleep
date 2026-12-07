## Refined User Story: /julio modules wider, modern and honest

**Classification**: feature
**Raw input**: On the private OrthoApnea proposal page (/julio): Resources/stock and the doctor portal already exist, so they show as live; Appointments needs a real filled-calendar photo; the work board module is not shown to the partner; module slides must be nearly full-page, wider and more modern; undated roadmap phases are not shown; the security section needs more images and a graphic treatment.

### As Julio (OrthoApnea), I want the proposal to show only what exists or is dated, with real images, so that I can judge the offer at a glance.

### Stakeholder Notes
- 👤 User: Julio reads this once, on a laptop or phone; art-led slides carry the message.
- 🏢 Client: nothing undated or internal (work board) is promised or shown.
- 🩺 Patient: none; screenshots use demo data only.
- 🚀 Platform: content stays in `julioContent.ts`, both languages in the same shape.
- ⚖️ Compliance: no certification claims, no amounts, never the incumbent product name.

### Acceptance Criteria
- [ ] AC1: The work board module is absent in ES and EN.
- [ ] AC2: The roadmap shows only the dated tile (Q1 2027); no undated phases.
- [ ] AC3: Resources and stock, and the doctor portal, are live in ES and EN.
- [ ] AC4: Appointments and calendar shows a real filled-calendar screenshot.
- [ ] AC5: Module slides are wide (near full page), with the image beside the text.
- [ ] AC6: Every security control has an image and the section renders as a graphic grid.

### defaults (decided without asking, the tests prove them)
- Keep only the dated Phase 1; undated phases are dropped, not hidden behind a toggle (JulioView.spec › AC2).
- Security visuals are generated SVG graphics per control, not screenshots (JulioView.spec › AC6).
- Calendar screenshot uses demo data only (JulioView.spec › AC4).
