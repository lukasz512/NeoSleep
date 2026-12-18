## Refined User Story: Resources library, stage 1 (replace files, versions, auto cover)

**Classification**: feature
**Raw input**: admin and manager should be able to change the files we added to Resources (care protocol, user guide), without a deploy. Built as a generic library module so clients can later manage their own folders and files. Apple-simple, UX first. The OrthoApnea part stays as is.

### As an admin or manager, I want to replace a Resources PDF by dropping a new file on its card so that every rep and doctor sees the current version without a deploy.

### Stakeholder Notes
- 👤 User: admin/manager replace and restore; rep/doctor/kam/msl only see the current file and its cover.
- 🏢 Client: tenants keep their own materials current themselves; later folders and portfolio reuse the same tables.
- 🩺 Patient: no direct effect, but clinical protocol PDFs must never silently roll back, so every replace is versioned and restorable.
- 🚀 NeoCRM/Platform: generic `library_item` / `library_item_version` wired to the existing `file_attachment` scaffold, no parallel file tables.
- ⚖️ Compliance: files in a private Supabase bucket, short-lived signed URLs, audit_log entry on replace/restore. No personal data in the library.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria (each one becomes a tagged test — CORE-182)
- [ ] AC1: Admin or manager drops a new PDF on the "Protocolo" card → the card shows the new cover, slide count and edition date, and still shows them after a reload and on the Resources grid for a rep.
- [ ] AC2: After a replace, an undo toast appears; pressing Undo brings the previous file back for everyone, no confirm dialog was shown.
- [ ] AC3: Admin or manager opens version history on a card → sees all versions (date, who, size) and restores an older one, which becomes current after a reload.
- [ ] AC4: A rep, kam, msl or doctor sees no replace or history controls, and the API rejects their upload/restore with 403; they only ever get the current version.
- [ ] AC5: A non-PDF, an empty file or one over the size limit is refused with a clear message and the current file stays unchanged.
- [ ] AC6: A rep opens a replaced document → the file served is the new one (signed URL), and the opened/progress meter keeps working for the existing documents.
- [ ] AC7: The two existing PDFs (protocolo-atencion, guia-uso) appear in the library from data after migration, with no repo-static file or id allowlist needed; the OrthoApnea partner section is unchanged.
- [ ] AC8: Admin or manager clicks the plus in the top-right of Resources, picks a PDF and a name → a new card appears with cover and slide count, also after a reload and for reps.
- [ ] AC9: Replace, version history, rename and delete all live under the card's 3-dots menu; no separate visible buttons are on the card.
- [ ] AC10: Admin or manager renames a card from its menu → the new name shows on the card and after a reload, including for the two seeded documents.
- [ ] AC11: Admin or manager deletes a card from its menu after a confirm → it disappears for everyone, also after a reload; the files stay in storage and the action is audited.
- [ ] AC12: A rep, kam, msl or doctor sees no plus and no manage items, and the API answers 403 to create, rename and delete.
- [ ] AC13: An empty or over-long name, or a non-PDF, is refused with a clear message and nothing is created.
- [ ] AC14: The X on the add-file dialog closes it, with or without a file picked (after a discard confirm when something is picked).
- [ ] AC15: Clicking the dark overlay with a file or name filled in does not close the add-file dialog and keeps what was picked.
- [ ] AC16: Every item in the card's 3-dots menu has an icon and Delete is shown in red.
- [ ] AC17: The add plus in the Resources header is the same primary green as the plus on Patients, not black.

### Open Questions
- none (the four decisions are in memory project_file_library_module.md)

### Hand-off
→ `/dev feat resources-library-stage1`
