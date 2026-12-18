# CORE-654: Questionnaire drafts do not outlive the signed-in user (GDPR Art. 9)

Audit finding: the patient questionnaire (`/q`) keeps in-progress health answers in localStorage for 24 h
(`app-q-draft:*`). Sign-out and user switch cleared rep form drafts but not these, so on a shared device
(a rep opens the link for a patient) the answers stayed readable after the rep signed out.

## Acceptance criteria

- AC1: When a user signs out, every saved questionnaire draft is removed.
- AC2: When a different user signs in directly, questionnaire drafts are removed as well.
- AC3: A patient on their own phone (no account, no user change) keeps their draft across reloads.
- AC4: A plain reload of a signed-in rep (initial user) does not clear drafts.

## Notes

- Verdict: drafts hold health answers (Art. 9), keyed by a hash of the link token, TTL 24 h. Kept (patient value), but bound to the device session of the signed-in user.
- Reuses `setupFormDraftSession`; no new registry.
