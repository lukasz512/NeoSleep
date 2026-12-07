import type { FormFieldDef } from "../../types/formField";
import { emailField } from "./identityFields";
import { licenseNumberFields } from "./licenseNumberFields";
import { LANGUAGE_OPTIONS } from "./localeFields";

/**
 * "Invite to collaborate" confirmation form — shown before sending a doctor-
 * type Lead a registration invite email (LeadsView.vue's inviteToPartner
 * action, POST /api/v1/lead/:id/invite). Prefilled from the Lead so staff can
 * correct a typo'd name/email before the invite goes out — same "verify
 * before converting" pattern as hcpForm.ts's moveToDoctors flow — but the
 * doctor sets their own password/clinic data later, on the public
 * registration page, so no password/role/status fields belong here.
 */

export const partnerInviteFormFields: FormFieldDef[] = [
  {
    key: "first_name",
    type: "text",
    labelKey: "app.identity.form.firstName",
    required: true,
    cols: 6,
  },
  {
    key: "last_name",
    type: "text",
    labelKey: "app.identity.form.lastName",
    required: true,
    cols: 6,
  },
  emailField(),
  {
    // CORE-313: language of this one invite mail; the host view preselects the lead's country default.
    key: "language",
    type: "select",
    labelKey: "app.clinical.email.language",
    options: LANGUAGE_OPTIONS,
    required: true,
    cols: 6,
  },
  // Optional here — prefilled from the lead when known; the doctor confirms or
  // enters it on the registration page, where it's required (NEO-51).
  ...licenseNumberFields({ nestUnder: "national_ids" }),
  {
    // Drives which licence field is shown; set from the lead by the host view.
    key: "region",
    type: "text",
    labelKey: "user.leads.form.region",
    hidden: true,
  },
];
