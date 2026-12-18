## Refined User Story: The board says when a write did not happen (CORE-586)

**Classification**: bug
**Raw input**: "On my phone I press Create, it seems to go through, but there is no message whether it worked, and on the computer the task is not there."

**Cause**: on pwa-dev the work board is read-only (`WORK_BOARD_FROZEN=1`, CORE-350), the API answers 503 to every write, and the dialog swallowed the error.

### As a platform admin, I want the board to tell me whether my ticket was saved so that nothing I type is lost silently

### Acceptance Criteria
- AC1: an admin whose create (or save, comment, attachment) fails sees the reason on screen and keeps the typed text.
- AC2: an admin on a read-only board is told so before typing and gets a link to the live board (https://pwa.neosleepcare.com/platform/board); the API exposes the read-only state (`GET /platform/work/teams` → `read_only`).
- AC3: after Create, a confirmation shows the ticket key and the card is there after a reload.

### Out of scope
- Offline queueing of tickets typed on a phone without a connection.
