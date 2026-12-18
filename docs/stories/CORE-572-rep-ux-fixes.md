## CORE-572 — Rep app: patient header, AHI range, past visits, missing items on phone

**Source**: UX review of pwa-dev as a rep; choices sent from the form `ux-handlowiec-r1` (2026-12-17). The calendar day-loss finding (P2) was skipped and is out of scope.

**Decided 2026-12-18 (Łukasz)**: any rep may mark a past visit completed or no-show, whoever booked it. This widens the 2026-09-26 rule (doctor, manager, admin). KAM and MSL are unchanged.

### Acceptance criteria
- AC1 — On a phone, after scrolling a patient card, the pinned header is opaque: page content never shows through it.
- AC2 — On a phone, after scrolling the patient list, the pinned header is opaque.
- AC3 — Saving a sleep study with an AHI outside 0–200 is rejected with a field error.
- AC4 — An out-of-range AHI already stored is shown as no data, and a shown AHI carries its study date.
- AC5 — Past appointments on the patient card are separated from upcoming ones, carry the year and a worded status; a past one still "scheduled" reads "Awaiting outcome".
- AC6 — Someone allowed to close appointments, and any rep for a past visit in their territory, can mark an awaiting one Happened / Did not happen from the list.
- AC7 — On a phone, the patient list and the Next step tab name in full what the patient is missing, for a rep too.
