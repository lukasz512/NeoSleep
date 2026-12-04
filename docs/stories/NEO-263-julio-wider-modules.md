## Refined User Story: /julio modules wider, modern and honest

**Classification**: feature
**Raw input**: On the private OrthoApnea proposal page (/julio): Resources/stock and the doctor portal already exist, so they show as live; Appointments needs a real filled-calendar photo; the work board module is not shown to the partner; module slides must be nearly full-page, wider and more modern; the roadmap keeps its tiles but hides the undated label; the security section needs more images and a graphic treatment; the bottom sections (tenancy, billing, compliance, next steps) become graphic sections with different layouts; repository file paths are hidden; every module has an animated image and stock and the doctor portal come first; certificates and ISO 27001/27701 appear only as planned, with 2027 as a goal.

### As Julio (OrthoApnea), I want the proposal to show only what exists or is dated, with real images, so that I can judge the offer at a glance.

### Stakeholder Notes
- 👤 User: Julio reads this once, on a laptop or phone; art-led slides carry the message.
- 🏢 Client: nothing undated or internal (work board) is promised or shown.
- 🩺 Patient: none; screenshots use demo data only.
- 🚀 Platform: content stays in `julioContent.ts`, both languages in the same shape.
- ⚖️ Compliance: no certification claims, no amounts, never the incumbent product name.

### Acceptance Criteria
- [ ] AC1: The work board module is absent in ES and EN.
- [ ] AC2: The roadmap keeps all three tiles; only the "Sin fecha / No date" label is hidden, the dated tile shows Q1 2027.
- [ ] AC3: Training and resources, and the doctor portal, are live in ES and EN.
- [ ] AC4: Appointments and calendar shows a real filled-calendar screenshot.
- [ ] AC5: Module slides are wide (near full page), with the image beside the text.
- [ ] AC6: Every security control has an image and the section renders as a graphic grid.
- [ ] AC7: Notifications show an overview screenshot (JPEG).
- [ ] AC8: The patient app shows a blueprint.
- [ ] AC9: Tenancy is split rows, each with a graphic, alternating sides.
- [ ] AC10: Billing is a connected numbered flow.
- [ ] AC11: Compliance is a now / next track.
- [ ] AC12: Next steps are a numbered stepper.
- [ ] AC18: Next steps are four cards, each with an animated illustration, a title and an explanation, in both languages.
- [ ] AC13: No repository file path is shown anywhere on the page.
- [ ] AC14: Training and resources comes first (no separate stock module), the doctor portal second; every module has an image; live modules precede build and planned ones.
- [ ] AC15: Certificates and ISO 27001/27701 are planned only; ISO is a 2027 goal with no certification claim.
- [ ] AC16: Module, security and tenancy graphics are animated.
- [ ] AC17: Sections fade in on scroll and are visible at once when motion is reduced.

### defaults (decided without asking, the tests prove them)
- All three roadmap tiles stay; only the undated label is hidden (JulioView.spec › AC2).
- Notifications show an overview image; the patient app shows a blueprint with 3+ bullets (JulioView.spec › AC7, AC8).
- Tenancy is split rows with a graphic each, billing a numbered flow, compliance a now/next track, next steps a stepper (JulioView.spec › AC9-AC12).
- Security visuals are generated SVG graphics per control, not screenshots (JulioView.spec › AC6).
- Calendar screenshot uses demo data only (JulioView.spec › AC4).
