# CORE-591: A new ticket starts work (built part)

Story: the limit that keeps automatic analysis affordable exists as one config value. NO runner executes the analysis yet, so a ticket filed from the phone gets no result "within minutes" today. The runner is CORE-702.

## Acceptance criteria
- AC1: The daily analysis cap is a config value (`WORK_ANALYSIS_DAILY_CAP`), conservative by default (5), ignores bad input, and stops at the cap.

## Not built here
- The runner that analyses a new ticket (CORE-702), and the push notice (P12) when it is ready.
