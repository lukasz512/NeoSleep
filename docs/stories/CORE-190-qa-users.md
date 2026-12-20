# CORE-190 — QA accounts, one per role, on dev and prod

**As** Łukasz and the QA checks, **I want** a login for every role on both environments, **so that** each role's screens can be checked as that role.

## Acceptance criteria
- [x] AC1: One script run creates an active login for admin, manager, kam, msl, rep, doctor and support, each with exactly its own role.
- [x] AC2: The doctor login is linked to an active practitioner record, and a patient record exists (patient login is not built yet).
- [x] AC3: Running the script again changes nothing in the row counts and keeps the passwords, and it heals a deactivated account.
- [x] AC4: The support account has an active `platform.users` row, which is its work-board access.
- [x] AC5: Passwords are written only to `.claude/local/qa-accounts.json` (mode 0600), never to the repo, and the DB holds only the bcrypt hash.
- [x] AC6: The dev run refuses a prod DATABASE_URL and the prod run refuses a dev one.

### Open Questions
- none

### Hand-off
Dev DB = project ladrzxlypdlkqtzcnucp (main `.env`), prod DB = xlblsuntdaoqhkayufrn (`.claude/local/supabase-dev.env`).
