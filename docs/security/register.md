# Security register

The working list of security controls on the way to ISO 27001. One row per item; the detail lives in
the linked ticket on the work board. Reviewed 2026-12-18.

This repository is public, so rows state the control and its status only. Findings stay in the ticket.

## Decisions (owner, 2026-12-17)

| ID | Decision |
|----|----------|
| D1 | Remove the default password first, with a read-only check of production accounts |
| D2 | Certification target: ISO 27001 (with ISO 27018 controls), then ISO 27701. SOC 2 and HIPAA only with a US client |
| D3 | The repository becomes private, with a free replacement for CodeQL |
| D4 | Start with a one-off external gap analysis |
| D5 | MFA for all staff |

## Status values

- **Done**: merged, tested, evidence record linked. The production date is in the record.
- **In progress**: a ticket is being worked on or waits for review.
- **Planned**: a ticket exists, work has not started.

ISO 27001:2022 control numbers are our own mapping, to be confirmed by the auditor.

## Add

| # | Control | ISO 27001 | Priority | Ticket | Status |
|---|---------|-----------|----------|--------|--------|
| 1 | No default password, password change enforced by the API | A.5.17, A.8.5 | Critical | CORE-574 | Done, [evidence](evidence/CORE-574.md) |
| 2 | MFA for all staff, with account recovery | A.8.5 | High | CORE-255, NEO-300 | Planned |
| 3 | Dependencies patched and watched | A.8.8 | High | CORE-570, CORE-547, CORE-185 | In progress |
| 4 | Security headers on app and website | A.8.9, A.8.26 | High | CORE-605 | Planned |
| 5 | Account lockout, password rules, sign-in alerts | A.5.17, A.8.5, A.8.16 | High | CORE-606 | Planned |
| 6 | Development separated from production, anonymized data | A.8.31, A.8.33 | High | CORE-189, CORE-339 | In progress |
| 7 | Least-privilege database role, row level security | A.8.3 | High | CORE-607 | Planned |
| 8 | Incident response and breach notification | A.5.24–A.5.26 | High | CORE-462 | Planned |
| 9 | Records of processing and DPIA | A.5.34 | High | CORE-469, NEO-179 | Planned |
| 10 | Processing agreements and sub-processor list | A.5.19–A.5.23 | High | CORE-373 | Planned |
| 11 | Patient data export, erasure and retention | A.5.34, A.8.10 | High | CORE-56, CORE-57 | Planned |
| 12 | Append-only audit log with alerts | A.8.15, A.8.16 | Medium | CORE-608 | Planned |
| 13 | ISMS foundation: policy, assets, risk, access review, training | Clauses 4–10, A.5.1 | Medium | CORE-464 | Planned |
| 14 | Restore drill and a second key holder | A.5.30, A.8.13 | Medium | CORE-206, CORE-38 | Planned |
| 15 | External penetration test before the audit | A.8.29 | Medium | CORE-609 | Planned |

## Remove or simplify

| # | Change | Ticket | Status |
|---|--------|--------|--------|
| 16 | Replace Web3Forms with our own contact route | CORE-610 | Planned |
| 17 | Move static hosting from FTP to Cloudflare Pages | CORE-611 | Planned |
| 18 | Confirm the Supabase Data API is off | CORE-612 | Planned |
| 19 | Remove unused code and endpoints | CORE-80 | Planned |
| 20 | Shorten the certification list | CORE-472 | Planned |

## Programme

| Change | Ticket | Status |
|--------|--------|--------|
| Private repository with free code scanning (D3) | CORE-613, after CORE-554 | Planned |
| External ISO 27001 gap analysis (D4) | CORE-614 | Planned |

## Keeping it current

A ticket that closes a row updates that row and adds `evidence/<ticket>.md` in the same pull request:
what was wrong, what changed, how it was tested, when it reached production, what is left.
