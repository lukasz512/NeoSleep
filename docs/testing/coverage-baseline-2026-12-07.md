# Coverage baseline, 2026-12-07 (CORE-391)

Measured with `pnpm coverage` (Vitest 5 + v8). Every file under `src` counts, including files no test loads. The earlier numbers counted only loaded files, so they looked better than the truth.

| Workspace | Lines | Branches | Functions | Statements |
|---|---|---|---|---|
| api | 83.43% | 71.02% | 86.49% | 79.66% |
| pwa | 73.38% | 68.61% | 67.88% | 72.42% |
| ui | 74.73% | 69.02% | 77.90% | 73.11% |
| stores | 68.12% | 52.08% | 69.35% | 66.54% |
| documents | 82.45% | 72.72% | 77.77% | 81.95% |
| prefs | 97.93% | 89.89% | 96.00% | 95.12% |
| web | 55.20% | 28.87% | 35.11% | 52.69% |

Outside the shared preset:

- `ajm corporativo` has its own config: 51.33% lines, 46.03% branches.
- `packages/device-order` has no vitest config yet, so it is not in the table. Its old loaded-files-only number was 98.03% lines.

## Old numbers (loaded files only, same day)

pwa 79.41/72.74, api 83.90/71.20, web 59.86/30.55, ui 77.74/72.66, stores 95.70/85.47, prefs 97.93/89.89, documents 95.91/92.30, device-order 98.03/93.10 (lines/branches). The drop for `stores` and `documents` comes from files that no test imports.

## Reading it

Floors per class are in `risk-classes.md`. Thresholds stay informational until CORE-394.
