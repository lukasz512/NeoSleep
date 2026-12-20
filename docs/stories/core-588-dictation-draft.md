# CORE-588: One dictation field, AI drafts the ticket

Decision round core-584-r1 (D1 = yes, P4), see core-584-phone-task-flow.md. Filing from the phone meant a title and
three fields by hand. In the New item dialog the admin dictates (or types) one note, taps Draft, checks the result and creates.

## Acceptance criteria

- AC1: An admin dictates a note in the New item dialog and taps Draft; the title, Problem, Change and Done when are filled in, and the original note stays in the Problem.
- AC2: When the AI is unavailable, the raw note lands in the Problem with the first line as a title, the admin sees why, and can still create.
- AC3: After reviewing, the admin taps Create; the drafted ticket is on the board with its text, also after a reload.
- AC4: The draft endpoint is for platform admins only, rejects an empty or oversized note, and sends nothing but the note to the model.
- AC5: When the draft fails, the admin sees the real reason in their own language (the provider refused it with its HTTP status, it did not answer in time, or it answered with no usable ticket), never a "we've been notified" line, and the provider's status is logged on the server.
- AC6: When the AI is not set up on the server (no key), the admin is told exactly that, the note still lands in the Problem, and Create still works.

## Notes

- `POST /api/v1/platform/work/draft { note }` returns `{ title, problem, change, done_when }`; 503 with one code per reason: `AI_NOT_CONFIGURED`, `AI_PROVIDER_REJECTED` (message carries `HTTP <status>`), `AI_UNREACHABLE`, `AI_BAD_REPLY`; the provider status and its error text are logged server-side, never the key.
- The original note is appended to the Problem as a quoted "Original note" block, so nothing the admin said is lost.
- Decided by default: the title falls back to the first 80 characters of the note when the AI fails.
