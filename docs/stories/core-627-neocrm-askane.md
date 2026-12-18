## Story: neoCRM page gets services, a brief, demo booking, team and "refer us"

**Ticket**: CORE-627
**Raw input**: "askane.agency is inspiration for the neoCRM page, content and UX. List what to add."
**Classification**: new page sections plus one API extension. Decisions: decision-form askane-r1, 2026-12-18.

### Decisions
D1 service cards plus a brief that goes to mail/WhatsApp · D2 a "from" price for onboarding only, amount supplied by Łukasz · D3 booking widget on the page, same Google calendar as NeoSleep but its own meeting type, visible to Łukasz as a calendar event · D4 team only, no customer quotes until written consent · D5 "refer us" with no percentage, one contact button.

### Facts found
- `/api/v1/booking/slots` and `/book` are public, rate-limited, and back the NeoSleep widget (`apps/web/src/components/BookingModal.vue`). `/book` creates a Google Calendar event with Meet, upserts a lead in the host's tenant and mails a NeoSleep-branded confirmation. Reused as-is, a neoCRM prospect would land in NeoSleep's lead table and mailbox.
- The widget is first-party (our API), so "this page does not follow you" stays true if slots load only after the visitor opens the booking.
- The neoCRM page is served from alfredjan.com, so the API must allow that origin (CORS).

### Acceptance criteria
- **AC1**: a visitor sees service cards (onboarding, data import, branding, new modules, monthly hours) and can add or remove each to a brief.
- **AC2**: the brief appears in the demo request (mail body and WhatsApp text) and is empty-safe when nothing is picked.
- **AC3**: only the onboarding card shows a "from" price, from config; with no amount set it shows none.
- **AC4**: no slot request is made until the visitor opens the booking.
- **AC5**: booking with `kind=neocrm` creates an event titled "Demo neoCRM" on the calendar, writes no lead into the NeoSleep tenant, and mails a neoCRM-worded confirmation.
- **AC6**: booking without `kind` behaves exactly as today.
- **AC7**: the team section lists people from config; with none configured the section is absent.
- **AC8**: a "refer us" block offers one contact button and mentions no percentage.
- **AC9**: every new text exists in es and en; the page keeps its keyboard order and 44 px targets.

### Blocked on Łukasz
The "from" amount (AC3) and team names and photos (AC7). Without them those two sections ship empty and hidden.

### Out of scope
Customer quotes and logos (need written consent), a referral percentage, Lighthouse rings.
