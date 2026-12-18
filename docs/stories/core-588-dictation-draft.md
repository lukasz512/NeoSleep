# CORE-588: One dictation field, AI drafts the ticket

Decision round core-584-r1 (D1 = yes, P4), see core-584-phone-task-flow.md. Filing from the phone meant a title and
three fields by hand. In the New item dialog the admin dictates (or types) one note, taps Draft, checks the result and creates.

## Acceptance criteria

- AC1: An admin dictates a note in the New item dialog and taps Draft; the title, Problem, Change and Done when are filled in, and the original note stays in the Problem.
- AC2: When the AI is unavailable, the raw note lands in the Problem with the first line as a title, the admin sees why, and can still create.
- AC3: After reviewing, the admin taps Create; the drafted ticket is on the board with its text, also after a reload.
- AC4: The draft endpoint is for platform admins only, rejects an empty or oversized note, and sends nothing but the note to the model.

## Notes

- `POST /api/v1/platform/work/draft { note }` returns `{ title, problem, change, done_when }`; 503 `AI_UNAVAILABLE` when the provider is down or unconfigured.
- The original note is appended to the Problem as a quoted "Original note" block, so nothing the admin said is lost.
- Decided by default: the title falls back to the first 80 characters of the note when the AI fails.
