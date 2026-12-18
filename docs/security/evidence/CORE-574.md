# CORE-574: no default password, password change enforced by the API

Register row 1. ISO 27001:2022 A.5.17, A.8.5 (mapping to be confirmed by the auditor).

## Finding (2026-12-17, internal review)

The API had a built-in initial password that it gave to active accounts without one, and the forced
password change was applied only by the app, not by the API.

## Exposure check (2026-12-17, read-only)

| Environment | Accounts accepting the old default |
|-------------|------------------------------------|
| Production | 0 of 12 |
| Development | 0 of 18 |

No account was waiting to receive it. No password reset was needed. This shows the state on that day,
not the sign-in history.

## Fix

- The built-in password and the startup assignment are removed. An account without a password gets
  one only through an emailed link.
- While a change is pending, the API answers 403 on data routes (`middleware/passwordChangeGate.ts`).
- The app keeps the user on the change-password screen, also after a reload.

## Tests

| Criterion | Test |
|-----------|------|
| AC1 first password only through the emailed link | `apps/api/src/passwordChange.spec.ts` (real database) |
| AC2 data refused while a change is pending, also after token refresh | same file |
| AC3 normal work after the change | same file |
| AC4 app stays on the change-password screen | `apps/pwa/e2e/password-change.spec.ts` |

- AC1 and AC2 fail on the code before the fix.
- [CI run](https://github.com/lukasz512/NeoSleep/actions/runs/50181898489) green.
- Code review before merge: [PR #725](https://github.com/lukasz512/NeoSleep/pull/725). One note, about
  previously assigned passwords, answered by the exposure check above.
- Smoke check on the development app on 2026-12-18 (Chromium desktop and phone, WebKit iPhone).

## Release

| Environment | Date |
|-------------|------|
| Development | 2026-12-18 |
| Production | not yet: ships with the next promotion from `dev` to `prod` |

## Left open

Stricter password rules and token revocation are tracked in CORE-606.
