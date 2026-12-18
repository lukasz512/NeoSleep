## Refined User Story: Patient app shell, home and visit request (NEO-336)

**Classification**: feature (slice 2 of the patient app, NEO-333 umbrella; follows NEO-335 sign-in, ADR-031).

### As a signed-in patient, I want to see my next visit and ask for a visit time, so that I never have to phone the clinic to book.

### Stakeholder Notes
- Patient: older users, large touch targets, one clear next step on the home screen.
- Clinic: receives up to 3 preferred times and confirms one (the staff side of confirming is the next ticket; a request stays "pending" until then).
- Platform: every route filters by the token's own patient id; a second patient sees nothing of the first.
- Compliance: the home shows only the patient's own first name and visits; nothing goes to a model.

### Acceptance Criteria
- AC1: `GET /patient-app/me` returns the patient's own first name, and `GET /patient-app/appointments` returns only their own visits (second patient isolated, real DB).
- AC2: A patient sends a visit request with 1 to 3 future preferred times and an optional note; 0, 4, a past time or a malformed time is refused.
- AC3: Only one request can be pending at a time; a second is refused with 409, and the patient can cancel the pending one.
- AC4: A patient reads only their own requests; another patient's request id is 404 and cannot be cancelled.
- AC5: In the PWA the signed-in patient sees the bottom tab shell (Inicio, Cita, Tareas, Avisos, Más), driven by config, in en/pl/mx.
- AC6: Inicio greets the patient by first name and shows the next visit, or an empty state with a button to ask for one.
- AC7: Tu cita lists the visits and lets the patient pick up to 3 times and send the request, which then shows as pending after a reload (real-backend e2e as the patient).
