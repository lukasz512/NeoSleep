# CORE-658: Cancel in-flight requests on sign-out and user switch

Audit finding: after sign-out, requests the previous user started can still be running; their responses
(or a token refresh) land in a session that is no longer theirs. CORE-653 drops late responses in the
stores that registered a guard; this stops the requests at the source.

## Acceptance criteria

- AC1: When the user signs out or another user signs in, every API request still in flight is aborted.
- AC2: Auth requests (login, logout, refresh) are never aborted by the reset.
- AC3: An aborted request shows no error toast and does not try a token refresh or sign anyone out.
- AC4: A token refresh that finishes after the reset does not store the new tokens.
- AC5: Requests started after the reset work normally.

## Notes

- One place: `fetchWithAuth` in `useApi.ts` tracks its controllers and registers one `onSessionReset` abort-all.
- The caller sees the existing `timeout` ApiError; the app is already on /login.
