## Refined User Story: Halo notification toasts

**Classification**: UI change, chosen by Łukasz on 2026-12-17 from four directions (decision D1: "2 halo").

### As any app user I want alerts whose remaining time is a ring around the icon so that they read as calm and modern instead of a progress bar.

### Acceptance Criteria
- AC1: Every toast type (success, info, warning, error) shows a status-coloured ring around its icon that drains over the toast's lifetime, a status-tinted glow under the card, and no bottom bar. A warning or error shows its status icon even when the caller names another one; touch targets are at least 44px high.
- AC2: Hovering, focusing or touching a toast pauses its time; leaving resumes with the time that was left.
- AC3: With reduced motion the ring and glow stay still.
