# Risk classes for test rigor (CORE-391, decision D1)

Each module belongs to one class. The class sets the coverage floor (D2) and how strictly its acceptance criteria (ACs) must be tagged to tests. Rules of thumb: the closer code is to patient safety, patient data or permissions, the higher the class.

| Class | Meaning | Line coverage floor | Branch coverage floor | Diff coverage (changed lines) | AC tag required |
|---|---|---|---|---|---|
| **A: critical** | Wrong behaviour can harm a patient or leak data | 90% | 80% | 90% | every AC, no exceptions |
| **B: standard** | Business logic and screens | 75% | 65% | 80% | every AC of an active story |
| **C: supporting** | Tooling, presentation glue, marketing site | 60% | 50% | 80% | on request |

Floors are informational until CORE-394 makes them blocking. The ratchet only goes up: a floor may be raised when coverage rises, never lowered.

## Class A: critical

Why: clinical content, patient identity data, access control, medical device ordering, audit trail.

| Area | Paths |
|---|---|
| Authentication, sessions, RBAC | `apps/api/src/auth.ts`, `apps/api/src/middleware/**`, `apps/api/src/routes/users.ts`, `apps/api/src/routes/invite.ts`, `apps/api/src/routes/doctorPanel.ts` |
| Tenant isolation | `apps/api/src/db/**`, `apps/api/src/context/**` |
| Patient data | `apps/api/src/routes/patient.ts`, `apps/api/src/routes/practitioner.ts`, `apps/api/src/routes/careTeam*`, `apps/api/src/queries/**` |
| Clinical records | `apps/api/src/routes/sleepStudy.ts`, `treatmentPlan.ts`, `encounter.ts`, `diagnostics.ts`, `signatureHandoff.ts` |
| Device orders and partner integration | `apps/api/src/routes/deviceOrders.ts`, `apps/api/src/routes/partners/**`, `apps/api/src/services/deviceOrders/**`, `packages/device-order/**` |
| Consent and document rendering | `apps/api/src/services/documentRenderer.ts`, `packages/documents/**` |
| Clinical forms in the app | `apps/pwa/src/components/questionnaire/**`, `apps/pwa/src/components/patient/**`, `apps/pwa/src/components/clinicalLists/**`, `apps/pwa/src/components/FormRenderer.vue`, `apps/pwa/src/components/AhiField.vue`, `apps/pwa/src/components/SignaturePad.vue` |
| Role gating in the app | `apps/pwa/src/router/**`, `apps/pwa/src/stores/**` (auth, session), `packages/stores/**` |

## Class B: standard

| Area | Paths |
|---|---|
| Rest of the API | `apps/api/src/routes/**` (calendar, appointment, leads, kpi, library, notification, push, search, territory, workBoard, and so on), `apps/api/src/services/**`, `apps/api/src/notifications/**`, `apps/api/src/mailer.ts` |
| Rest of the rep app | `apps/pwa/src/views/**`, `apps/pwa/src/components/**`, `apps/pwa/src/composables/**`, `apps/pwa/src/utils/**` |
| Shared UI | `packages/ui/**`, `packages/prefs/**`, `packages/i18n/**` (parity is also a CI gate) |
| API client | `apps/api/client/**` |

## Class C: supporting

| Area | Paths |
|---|---|
| Marketing site | `apps/web/**` |
| Telegram bot | `apps/telegram/**` (no tests today) |
| Email templates | `packages/email/**` (no tests today) |
| Vuetify factory, brand tokens | `packages/vuetify/**`, `packages/brand/**` |
| Boot, plugins, config glue | `apps/pwa/src/boot/**`, `apps/pwa/src/plugins/**`, `apps/pwa/src/config/**` |

## Rules

1. A module not listed here defaults to class B.
2. Moving a module between classes needs a line in this file with the reason, reviewed like code.
3. Class A code never ships with a failing or skipped test. A skipped class A test needs a ticket number in its title.
4. API tests in class A and B run against a real PostgreSQL (project rule, no mocked pg).
