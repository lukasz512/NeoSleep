## Refined User Story: Patient search in the document inbox travels in a POST body

**Classification**: security fix (CodeQL alerts #90 and #91, `js/sensitive-get-query`)
**Raw input**: The inbox patient search sends a name and birth date in the URL of a GET. Move it to POST.

### As a doctor or receptionist, I want the patient I search for to stay out of URLs, so that health data does not end up in access logs, proxies or browser history.

### Decisions
- Decided without asking: same path, method POST, JSON body `{ q, birthDate? }`; same roles, same patient-scope filter, same `no-store` header. The old GET is removed, not kept beside it.
- Comparison task: the same change is also given to the Copilot agent and compared by Łukasz; this branch is the Claude result.

### Stakeholder Notes
- ⚖️ Compliance: a patient name and birth date are health data; URLs are logged by servers and proxies.
- 🚀 Platform: only the inbox view calls this endpoint.

### Acceptance Criteria
- [ ] AC1: The inbox patient search is a POST with the name and optional birth date in the body; a GET with the name in the URL finds nothing, and the view never puts them in the URL.

### Out of scope
- Other search endpoints (none are flagged).
