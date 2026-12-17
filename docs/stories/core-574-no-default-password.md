# CORE-574 - No default password, forced change enforced by the API

**User:** any staff member with a new or reset account.
**Client/tenant:** nobody can enter a tenant with a password published in the repository.
**Patient:** health data stays closed to an account that has not set its own password.
**Platform:** one rule for every tenant, enforced at the trust boundary.
**Compliance:** removes a default credential (ISO 27001 A.5.17, GDPR Art. 32).

As a staff member I set my own password, and until I do, the system gives me nothing else.

## Acceptance criteria
- AC1: An account without a password gets its first one only through the emailed link; no built-in password opens it.
- AC2: While a password change is pending, the API refuses data requests.
- AC3: After changing the password the user signs in and works normally.
- AC4: The app keeps a flagged user on the change-password screen, also after a reload.

Out of scope: MFA, lockout, longer passwords (separate tickets). Accounts check 2026-12-17: no account accepted the old default.
