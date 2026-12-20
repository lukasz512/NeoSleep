## Refined User Story: Opening a day does not change the remembered calendar view

**Classification**: bug fix, found by /code-review of CORE-492.
**Raw input**: the calendar saved every view change, including the jump from Month to Day when a day is opened (CORE-508).

### As a signed-in user, I want the calendar to reopen on the view I picked myself, so that opening a single day from Month does not turn my next visit into a Day view.

### Acceptance Criteria
- [ ] AC1: opening a day from the month grid keeps the saved view (`CalendarView.remember.spec.ts`).

### Stakeholder Notes
- 👤 User: the saved view matches their last own choice. 🏢 Client / 🩺 Patient / ⚖️ Compliance: no effect (UI preference stored on the device). 🚀 Platform: no change.
