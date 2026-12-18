## Refined User Story: Form drafts on phone

**Classification**: feature.
**Raw input**: Decisions D1 + D2 of the phone UX review (ux-a11y-pwa-r1, 2026-12-17): "drafts first"; "patients: only until the tab closes". The offline save queue with editing is D3 and is NOT part of this story.

### As a rep on a phone, I want what I typed in a form to survive a reload, a killed app or a phone call, so that I never retype a record.

### Stakeholder Notes
- User: reps fill forms in cars and corridors; the OS kills the PWA in the background and the form is gone.
- Client: fewer half-entered records and fewer "the app lost my data" tickets.
- Patient: health-related fields may be typed. A patient draft stays in this tab only (sessionStorage) and never outlives it; nothing leaves the device.
- Platform: one mechanism in the shared form renderer, so every entity form gets it, white-label tenants included.
- Compliance: drafts hold personal data on the device. They are tied to the signed-in user, removed on sign-out, and patient drafts die with the tab.

### Acceptance criteria
- AC1: A rep types into a new-record form, reloads the page and opens the same form again: a bar offers to restore the draft, and Restore puts the typed values back.
- AC2: A saved form, a draft discarded from the bar and a closed form whose changes were discarded leave no draft behind.
- AC3: A patient form's draft is kept only for the tab (session storage, never local storage), so a new tab does not offer it.
- AC4: Signing out removes every draft, and a different user on the same browser is never offered another user's draft.
- AC5: A draft of one record is offered only when that same record is edited, never for another record or for a new one.

### Decided by default (a test proves it)
- A draft older than 7 days is not offered and is purged.
- Only the changed fields are stored, and a draft is written after a 500 ms pause in typing.
- When storage is blocked or full the form works as before and nothing is kept.

### Open questions
- none (offline editing is D3, discussed separately)
