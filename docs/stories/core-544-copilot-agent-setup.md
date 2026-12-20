## Refined User Story: CORE-544 Copilot agent can follow our rules and run the project

**Classification**: feature (internal tooling)
**Raw input**: "How can I use GitHub Agents here?" Decision form github-agents-r1 (2026-12-17), D1: instructions plus environment.

### As the repo owner, I want the GitHub Copilot agent to know our rules and to run our tests, so that its pull requests need less correction

### Stakeholder Notes
- 👤 User: Łukasz, who starts agent sessions and reviews their pull requests.
- 🏢 Client: no direct effect.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: platform-wide, no tenant data.
- ⚖️ Compliance: the agent environment gets test-only values, never repository secrets.

### Acceptance Criteria
- [ ] The agent environment builds every workspace package CI builds, on the same runner and Postgres image, and migrates the database.
- [ ] The test settings reach the agent's session, and none of them comes from repository secrets.
- [ ] The repo instructions tell the agent the non-negotiable rules and how to check its work.

### Open Questions
- none

### Hand-off
→ `/dev`.
