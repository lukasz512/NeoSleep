## Story: neoCRM page published at alfredjan.com/neoCRM

**Ticket**: CORE-537
**Raw input**: "I want what we have now in the neoCRM presentation moved to the production address alfredjan.com/neoCRM."
**Classification**: deploy of an existing page, no new product copy.

### As Łukasz, I want the current neoCRM product page served at alfredjan.com/neoCRM, so that I can send that one address to clients.

### Facts found
- The page lives in `clients/ajm/corporativo/neocrm/` and was never deployed. `/corporativo/neocrm/` only shows the AJ Management site, because `.htaccess` sends every unknown path to its `index.html`.
- The NeoSleep `FTP_*` account is scoped to `/home/…/neosleepcare.com/` (deploy-notes.md, incident 2026-07-30), so it cannot write to alfredjan.com's document root. A separate FTP account scoped to alfredjan.com is needed.

### Decisions (decision-form neocrm-alfredjan-r1, 2026-12-15)
D1 the page from dev · D3 canonical `/neoCRM` plus alias `/neocrm` · D4 Claude finds the FTP path · D5 standard dev → prod. D2 dropped: the old address never existed.

### Acceptance criteria
- **AC1**: the build for `/neoCRM/` produces a page whose scripts and styles all load from `/neoCRM/…`.
- **AC2**: the build holds only the neoCRM page: no AJ Management bundle and no `/corporativo/` path.
- **AC3**: `/neocrm` (lower case) answers with a 301 to `/neoCRM/`, keeping `?lang=en`.
- **AC4**: the deploy workflow writes to the alfredjan.com document root with its own FTP account and never reuses the NeoSleep `FTP_*` secrets.

### Out of scope
The AJ Management site under `/corporativo/` and its deploy stay as they are.
