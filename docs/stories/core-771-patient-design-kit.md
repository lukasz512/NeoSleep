## Refined User Story: Patient app design kit (CORE-771)

**As a** patient, **I want** the app to feel like the clickable prototype (a sky that follows the time of day, glass cards that pour in, a glass tab bar), **so that** the app is calm and pleasant to open every day.

### Design
`@neo/ui` gets a small patient kit: `PatientSky` (three skies: morning 05-11, day 11-19, night 19-05, cross-fading, stars at night), `GlassCard` and the `pk-*` tokens. The patient layout shows the sky behind every tab; Home, Tareas, Avisos and Progreso use the glass cards; the tab bar is glass. Motion is switched off for people who ask for reduced motion.

### Acceptance Criteria
- [ ] AC1: The sky shows the part of the day (morning, day, night) for the current time and lights only that layer.
- [ ] AC2: A glass card shows its content and enters with a staggered order.
- [ ] AC3: A real-backend e2e opens a patient tab and sees the sky and glass cards.
- [ ] AC4: The NeoSleep splash logo fades out on patient tabs and does not stay in the middle of the screen.
- [ ] AC5: Every patient tab has a top bar with the app logo and an avatar (patient initial) that opens Más.
- [ ] AC6: The patient blueprint (docs/blueprints/patient-app/manifest.json) has a route for every built or sample screen and no screen left as todo.
- [ ] AC7: Record my night and night moment by moment (/p/noche), with marked sample data.
- [ ] AC8: Ask the assistant (/p/pregunta): quick questions, answers, privacy note and disclaimer, with marked sample data.
- [ ] AC9: Treatment path (/p/camino) and jaw pain advice with a private note of the day (/p/dolor).
- [ ] AC10: Home shows greeting, calm-night gauge, mood, night strip and links to the new screens.
- [ ] AC12: The harness checks an app against its blueprint by itself: a checker script, a hook after every edit, a prompt hook and a pre-push step.
- [ ] AC11: The More tab links night, assistant, path and pain (config in patient/nav.ts).

### Out of scope
Real backend for recording, assistant, path and notes (sample data marked); shop and search (parked).
