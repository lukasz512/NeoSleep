## Refined User Story: Patient panel with night snore tracking

**Classification**: feature (new health-data source, new patient surface).
**Raw input** (translated): "This thread is for the patient. Prepare the panel and see what we can do for them. I want an app that records at night and checks whether things improve."

### As a patient in DAM treatment, I want to record my nights and see whether my snoring goes down, so that I stay with the treatment and my care team knows when to adjust it.

### Stakeholder Notes
- User: today records in a third-party app (RoncoLab, protocol slide 19); the result does not reach NeoSleep by itself.
- Client: adherence and follow-up data tied to the patient card; a visible before/after.
- Patient: advance decisions use the snore result, so wrong numbers have a clinical effect. Snoring is not apnea; apnea stays with the Biologix study.
- Platform: reusable for any tenant; builds on the NEO-285 patient app (NEO-286..296, mostly backlog).
- Compliance: bedroom audio, including the partner's voice, is highly sensitive (GDPR art. 9, LFPDPPP). Claiming apnea detection likely makes it a medical device (MDR, COFEPRIS): needs legal review.

### Technical constraint
An installed web app on iOS loses the microphone when the screen locks (WebKit bug 239602). Reliable all-night recording needs a native wrapper (Capacitor or similar).

### Medical-Industry Trend Check
- SnoreLab vs polygraphy: acceptable mainly for heavy snoring, cannot detect obstructive events (https://pubmed.ncbi.nlm.nih.gov/34299777/).
- SnoreLab exports CSV and session reports; no public API found (https://www.snorelab.com/snorelab-app-privacy-policy).

### Decisions (round 1, answered 2026-12-17, all recommended variants)
- D1: stage 1 is a progress panel fed by RoncoLab reports; an own recorder is trialled in parallel and compared.
- D2: only numbers and a few short loudest clips leave the phone, clips only with the patient's consent.
- D3: snoring plus 3 morning questions (device worn, sleepiness, jaw pain); never presented as an apnea diagnosis. This replaces NEO-285 D4 "no sleep diary".
- D4: patient and clinician see the trend; the dentist gets a "still snoring" signal and decides on the advance.
- D5: clickable prototype first, shown to Dra. Lorena before building.

Prototype: https://claude.ai/artifact/BrUtoCYYCihsxwXB16SYpN

### Planned criteria (draft, become tagged AC1..n in the development thread)
- [ ] AC1: a patient uploads a night report -> patient panel and patient card show the night, also after a reload.
- [ ] AC2: a patient with baseline and treatment nights sees both averages side by side.
- [ ] AC3: a patient answers the 3 morning questions -> the clinician sees them on that night.
- [ ] AC4: without consent no audio clip is stored on the server.
- [ ] AC5: snoring after 2 weeks on a level shows the dentist a signal; nothing changes the level by itself.

### Iteration 2 feedback (2026-12-17)
Mobile first; patient calendar that lists only days with something on them; own notes; fill-in forms about sleep; appointment notifications; change an appointment; more minimal, more UX. Several iterations expected.
UX verdict on prototype v2: one primary action per screen, targets 44px+, one question per screen; loading, empty, error and offline states still to design.

### Decisions (round 2, answered 2026-12-17, all recommended variants)
- D1: same shell as the doctor's app (app bar, floating bottom nav), calmer content.
- D2: the home screen changes with the time of day (morning result, day plan, night recording).
- D3: rich motion at key moments only; respects reduce motion.
- D4: treatment milestones; no streak that can be lost.
- D5: the patient picks up to 3 slots, the clinic confirms one.

Prototype v3 (same link) applies them.

### Iteration 3 feedback (2026-12-17)
"Still not it": look at the top medical apps; bolder, more modern look, glass panels, lots of physics-based motion, entry and exit animations.
Prototype v4 (same link): sky background that follows the time of day, glass cards, spring motion, enter and exit transitions, swipe between tabs, one row of key gauges, scrubbable night graph. References were App Store screenshots of medical and sleep apps; no authoritative "top 10" ranking was found.

### Iteration 4 feedback (2026-12-18)
v4 is much better. Asked for: a much fainter, very slow background that still shows off the glass; a calmer main button that is not full width; kinder wording than "snoring"; a readable time picker; tasks as pleasant as the morning view; order tracking in the "my path" style; and a patient search with AI over the website, FAQ and more.
Prototype v5 (same link) applies them. Defaults: the night is described as "% calm"; apnea figures come only from the sleep study, never from the phone recording; the AI search and the order tracker are sample data.

### Iteration 5 feedback (2026-12-18) and v7

- Icon buttons (recording: cancel and hold-to-wake; CTAs with icons); icons on every notification.
- Search icon next to the bell, same place as the doctor's app, with patient functions.
- More graphical forms; the QR forms (consent with signature, STOP-Bang, medical history) can also be answered in the patient app.
- Something alive on every screen (blinking tracker point, animated day/morning greeting). Morning, day and night scenes are liked.

## Open Questions
- [x] Round 3 (2026-12-17): AI answers only from sources; patient data stays outside the model; the patient orders and pays.
- [ ] Does patient ordering cover the spare device? Proposed default: accessories bought directly; spare device paid in the app, made only after dentist approval.
- [ ] Epworth sleepiness scale needs a licence for commercial use; confirm before building.
- [ ] Dra. Lorena: morning questions, signal threshold, which numbers the patient sees.
- [ ] Legal: audio clips and another person's voice.

### Hand-off
-> prototype review, then `/arch assess` and build tickets (on top of NEO-286..296).

## Iteration 6 feedback (2026-12-18) and v8

Feedback: more graphic, card-based screens; a legal-document look for consent with a privacy mark (the user said "MPSR", read as the privacy notice; Mexico's law is LFPDPPP, not GDPR, so the seal says LFPDPPP); stars along the journey; the journey shows only the process of the current moment (no everything-at-once); the question in the picture screen sits lower and vertically centred; "Tu descanso" gets more detail; notices bigger and more graphic; "Mi camino" more graphic; far more interactivity.

v8 changes (prototype only, kept outside git):
- Tu descanso: Night / Week / Before-and-after switch; night chips, donut with times, tappable timeline, stat tiles, playable demo samples.
- Avisos: large illustrated cards, one big action button each, dismiss, "all caught up" empty state.
- Mi camino: winding road with 5 stage nodes and stars; only the current stage's steps are open, past stages show a star, future stages are locked; order tracker appears from the delivery stage on.
- Documents and consent: paper documents with stamps; consent screen with three earned stars (read, accept, sign), privacy rights list and LFPDPPP seal.
- Question screen: picture and question centred in the free space.

Still open: does patient ordering cover the spare device (proposed: accessories bought directly; spare device paid in the app, made only after dentist approval).

## Iteration 7 feedback (2026-12-18) and v9

Feedback: the donut fills around the ring and the smaller parts take real room; yes/no answers coloured (green, not red); notices must not all animate the same way (only one lively card) and carry people in the background; purple/blue background too light (night version preferred); the green road in "Mi camino" is nonsense and must be redrawn.

v9: donut arcs animate around the ring with a minimum visible share for the small parts; Si green, No amber; only the first notice animates, each notice has illustrated people (stand-ins for real photos, which need a licensed source); darker blue/purple sky; "Mi camino" is a vertical stepper with a progress line.


## Iteration 8 feedback (prototype v10) and round 4 decisions
- View 6 (Yes/No) too colourful; Progreso needs more animation; Avisos wants real photos (not silhouettes); Mi camino better but too many colours, bubbles and Demo control should be glass, looked 90s; wants more glass, wow effects, centered elements, not everything 100% wide; build skills first.
- Round 4 answers: D1 WebGL device and moon (three.js, hero screens only); D2 view-designer skill plus shared glass kit; D3 Unsplash/Pexels for now (credits in CREDITS.md); D4 per-tenant accent from app_config, teal default; D5 WebKit screenshots plus phone checklist.
- v10: real glass cards, neutral glass Yes/No, floating capsule controls, centered hero ring with count-up and sheen, asymmetric stats, calmer notice headers, stage colours reduced to the accent, CSS 3D tilt medallion. Photos still placeholders: sites block automated download.
- Open: spare device ordering (default: accessories bought directly, spare device paid in app and made only after dentist approval).

## Iterations 9-13 (prototype v11-v19), final prototype decisions
- v11-v15: glass sphere donut, richer "Tu cita", neutral grey monochrome background, higher contrast for older users, shimmer on the primary CTA only, pulsing and pen icons, unified card whites, faster ease-out entries.
- v16-v19: "Faltan N dias" is a round glass clock; Yes/No tiles are transparent, selected Si is accent green and selected No is red; big cards enter like liquid (pour and blob with squash and stretch, children follow after 0.35-0.8 s); the consent card has a full-width icon band with a pen that signs; its CTA is centred.
- Photos: Avisos still uses illustrated stand-ins; real photos need user-supplied files (credits in CREDITS.md).
- Open: spare device ordering (default: accessories bought directly, spare device paid in app and made only after dentist approval).

### Acceptance Criteria (prototype hand-off)
- The story records the final prototype decisions and the development brief for the build thread.
- The open spare-device ordering question stays visible in the story until it is answered.
- The patient app opens at /p behind its own sign-in (slice 1, NEO-335); later slices add the screens.

### Development brief (next thread, long run)
Build the patient panel in apps/pwa on the doctor shell: every screen a real route with its own URL (deep-linkable, back button works, notification links land on the right screen), API + DB behind each action, tenant accent from app_config, i18n keys in en/pl/mx, a tagged test per acceptance criterion and a real-backend e2e per screen, WebKit screenshots and a phone checklist. Prototype source: .claude/local/prototypes/neo-333 (Artifact BrUtoCYYCihsxwXB16SYpN).
