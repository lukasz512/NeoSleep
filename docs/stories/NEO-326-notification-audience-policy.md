# NEO-326: Notifications reach only the right people

## Problem
A doctor saw "a doctor joined" about other doctors. Every producer chose its own recipients, and admins and managers were notified with no region filter.

## Policy (decided by Łukasz, decision-form D1-D4)
- Admin: everything. Manager: only their own region (patient's or doctor's region). Doctor: events about themselves and their own patients. Never "doctor joined" or problem-report triage.
- Patient-facing notifications: visits and reminders only. Not built here (follow-up).

## Acceptance criteria
- **AC1** A doctor never sees staff-only events (doctor joined, new problem report), including rows delivered before this change; the bell and unread count hide them.
- **AC2** "Doctor joined" reaches admins, managers of the doctor's region and the inviting staff member; not managers of other regions, not other doctors.
- **AC3** New study, result ready, treatment-plan change, patient assigned, visit completed, questionnaire and document events reach the patient's assigned doctor and the staff audience, never another doctor.

## Coverage matrix
| Event | Producer | Test |
|---|---|---|
| doctor joined | invitePractitioner | invitePractitioner.spec AC2, audience.spec AC2 |
| study added / result ready | sleepStudy | patientEvents.spec AC3 |
| plan changed | treatmentPlan | patientEvents.spec AC3 |
| patient assigned | patient | patientEvents.spec AC3 |
| visit booked/moved/cancelled/completed | appointment | appointment.spec |
| questionnaire, document, device order, partner status | respective commands | patient.spec (questionnaire); others share `resolvePatientAudience` |

## Follow-ups
Patient-facing notifications (D2), encounter-completed event, audience review of `patient_email_bounced`.
