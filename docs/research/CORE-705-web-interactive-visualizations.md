# CORE-705: Where interactive visualizations beat photos on apps/web

**Classification:** Feature (research + one pilot artifact; no change to `apps/web` yet).

## Facts found
- `visualize` skill installed in `.claude/skills/visualize` (offline interactive models, step-through lessons).
- Candidate placements: /for-patients (how apnea blocks airflow, how the device works, treatment flow), /for-professionals (night report), /julio.
- Any explainer is medical content: needs PL and MX copy and clinical sign-off (source: `docs/clinical/protocolo-atencion/README.md`).

## Five lenses
- User: patients and referring doctors understanding the therapy. Client: n/a. Patient: wrong anatomy or claims could mislead; clinical review. Platform: component must be reusable across tenants and locales (copy in i18n JSON). Compliance: no efficacy claims beyond the approved protocol.

## Draft criteria for the follow-up build tickets (they get their ACs and tests there)
- C1: shortlist of placements with the reason each beats a photo.
- C2: one pilot explainer published as an artifact, copy in EN plus PL or MX.
- C3: respects reduced-motion and works on a phone.
