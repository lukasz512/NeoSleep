## Refined User Story: neoCRM page 3D security office and brand shop

**Classification**: feature (visual change on the neoCRM page, `clients/ajm/corporativo`)
**Ticket**: CORE-535 (follows CORE-511)

**Story**: As a prospect reading the neoCRM page, I want the brand and security sections to be 3D scenes that
one parcel travels through, so that white-labelling and security are something I watch, not only read.

### Acceptance criteria
- **AC1** Scrolling section 04 drives the parcel through the office, in one door and out the other.
- **AC2** The office is full width and fills most of the window, on desktop and phone.
- **AC3** Without WebGL or with reduced motion the still layers diagram stays; every text exists in ES and EN.
- **AC4** The order is: sealed parcel, kick, office, and only then the stamp.
- **AC5** Three coloured dots pick a brand and re-theme the whole page.
- **AC6** The parcel enters the brand shop from the right, leaves by the left; the dots and languages sit under it.

### Proof
Unit: `clients/ajm/corporativo/src/neocrm/factory.spec.ts`. Browser: `clients/ajm/corporativo/e2e/neocrm-office.spec.mjs`.
The page has no backend, so there is no API path.
