## Refined User Story: A document inbox of its own, with manual patient matching

**Classification**: feature (UX rework of CORE-484)
**Raw input**: The file inbox in the global search feels out of place. Give it its own view where files are added, wait, and are assigned to patients, including by hand when the file name matches nobody.

### As a receptionist or doctor, I want a Document inbox where my waiting files are listed with their deletion date, so that I assign each one to the right patient, also when the file name does not help.

### Decisions (UX review round, answered 2026-12-14)
- D1: a separate "Document inbox" view in the main navigation, plus one shortcut line in the search palette ("Files waiting: N, …") and a toast "Added to the document inbox" with an "Open inbox" link after a drop. The palette only searches: the "+" button and the proposals panel are gone; the microphone stays in the search.
- D2: manual patient search by name, with the date of birth as an optional filter. No national ID number (PESEL or other) in queries or logs.
- Decided without asking: the deletion date shows on every waiting file, also while a search text is typed; a file with no match can be attached to a manually chosen patient inside the user's scope; attaching always goes through a confirmation that shows the patient's name and date of birth.

### Stakeholder Notes
- 👤 User: one place to see and clear the backlog instead of a panel that hides in the search.
- 🩺 Patient: two patients can share a name; the date of birth in the confirmation prevents a document landing in the wrong chart.
- ⚖️ Compliance: health data, 7-day retention stays; no identifier numbers are searched or logged.
- 🚀 Platform: same API roles as CORE-484 (admin, doctor, manager); reps see none of it.

### Acceptance Criteria (each one becomes a tagged test — CORE-182)
- [ ] AC1: Every waiting file in the Inbox view shows its deletion date, with a warning style when one day or less is left, also while a patient search text is typed.
- [ ] AC2: Before a file is attached, a confirmation shows the file, the patient's name and date of birth; nothing is attached until the user confirms, and "Choose another patient" goes back without attaching.
- [ ] AC3: A user searches a patient by name (min. 2 letters), optionally narrows by date of birth, and sees only patients inside their own scope; a rep is refused and an ID number is not a search input.
- [ ] AC4: A user drops or picks several files at once (max 5) and all are stored; more than 5, a wrong type or an oversize file is refused with a message and nothing is stored.
- [ ] AC5: After a drop anywhere in the app a toast links to the Inbox; the search palette shows one line with the count and the soonest deletion date and opens the Inbox; with nothing waiting there is no line.
- [ ] AC6: A rep gets no Inbox view, no navigation item, no drop zone and no palette line.
- [ ] AC7: The Inbox view and the palette line read in EN, PL and MX, all copy from i18n.

### Out of scope
- Preview of the file inside the assign step (follow-up).
- Reading document text (OCR) to improve matching.
