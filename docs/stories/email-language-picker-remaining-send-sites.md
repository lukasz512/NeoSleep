## Refined User Story: Email language picker on the remaining send sites (CORE-313)

**Classification**: feature
**Raw input**: "Add the language picker to the remaining send forms: appointment mail, lead offer, partner/doctor invite" (follow-up of CORE-268, docs/stories/sender-visible-email-language-picker.md).

### As a rep or admin sending an appointment mail, a lead offer or a doctor invite, I want to see the language the mail will go in, preselected from the recipient, and change it for this one send, so that the recipient reads it in a language they understand and I never send blind.

### Stakeholder Notes
- 👤 User: the sender sees "Email language" in each send step, same control and wording as the questionnaire dialog; today the language is derived silently (`patientEmailLocale` or `localeForCountry(region)`).
- 🏢 Client: fewer wrong-language mails to patients, leads and doctors; a bilingual recipient can be written to in the other language.
- 🩺 Patient: appointment instructions arrive in a language the patient reads; no clinical effect beyond comprehension.
- 🚀 NeoCRM/Platform: reuses `EmailLanguageSelect.vue` and the `body.language` contract from CORE-268; `identities.language` stays the single default and the override is never stored.
- ⚖️ Compliance: no new data; the override is per send and not persisted on the identity. No early flags.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria (testable)
- [ ] Appointment patient mail (confirm / reschedule / cancel / reminder paths in `commands/appointmentPatient.ts`) accepts an optional `language` and renders in it; without it the mail uses `patientEmailLocale(patient_language, patient_region)` as today.
- [ ] Lead offer mail (`SendLeadOfferEmailCommand`) accepts an optional `language`; default is the lead's language, falling back to `localeForCountry(region)`.
- [ ] Partner/doctor invite (`invitePractitioner.ts`) accepts an optional `language`; same default rule.
- [ ] An unsupported language on any of the three is rejected with a validation error before anything is sent or stored (real-DB tests).
- [ ] The language is never written back to `identities`.
- [ ] Each of the three send UIs shows `EmailLanguageSelect` preselected from the recipient's language and sends the choice as `body.language`.
- [ ] Copy for the picker comes from the existing i18n key; no new keys unless a send UI needs its own label (EN first, PL and MX parity).

### Decided by default (test proves it)
- User welcome / reset-password mails (`commands/users.ts`) are out of scope: they go in the user's own `identities.language`, which the admin already sets in the user form; no per-send override.
- A send with no `language` keeps today's behavior exactly.

### Open Questions
- none

### Hand-off
→ `/dev feat email-language-picker-remaining-send-sites` (small, self-contained, reuses CORE-268 plumbing)
