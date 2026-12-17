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

### Acceptance Criteria
Written after the round-1 decisions (recorder, audio retention, claims, visibility, priority).

### Open Questions
- [ ] Round 1, D1-D5 (decision form).

### Hand-off
-> `/arch assess` after round 1, then tickets.
