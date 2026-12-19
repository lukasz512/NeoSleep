## Refined User Story: The clinic answers a patient's visit request

**Classification**: feature (slice A of the patient app, NEO-333 umbrella; follows NEO-336).

### As a doctor or clinic admin, I want to confirm one of the patient's preferred times or decline the request, so that the patient gets a real visit without a phone call.

### Stakeholder Notes
- User: the clinic sees pending requests on the patient card and in the Calendar flow, answers in one tap.
- Patient: sees the result (confirmed visit or declined) in Tu cita after a reload.
- Platform: confirm reuses the calendar's CreateAppointmentCommand (scope, double-booking, patient email).
- Compliance: access follows the patient access policy (a doctor sees only their own patients).

### Acceptance Criteria
- AC1: A doctor lists pending requests of their own patients only; another doctor's patients are not listed.
- AC2: Confirming one of the patient's preferred times books the visit, marks the request confirmed, and the patient's visit list shows it.
- AC3: A time that is not one of the preferred ones is refused (400); an already answered request is refused (409).
- AC4: Declining closes the request and the patient reads it as declined; the patient can then send a new request.
- AC5: Another doctor cannot confirm or decline the request (404).
- AC6: On the patient card the clinic sees the pending request with the chosen times and a Confirm and a Decline button; after confirming the card shows the visit (real-backend e2e as the doctor).
- AC7: Tu cita shows the confirmed visit or the declined request after a reload (real-backend e2e as the patient).

### Open Questions
- none (decline has no reason text in this slice; the patient is told to pick other times).
