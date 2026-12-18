import { describe, it, expect } from "vitest";
import {
  historyActionIcon,
  historyActionColor,
  historyEntityTypeLabel,
  historyFieldChanges,
  historyValueLabel,
  historyHeadline,
  historyHeadlineCoversChanges,
  isClinicalHistoryEntry,
  groupHistoryByDay,
  historyDayLabel,
  historyActorLabel,
  historyCategory,
  historyFieldLabel,
  historyDateTime,
  historyFacts,
} from "./historyLabels";
import en from "@i18n/en.json";
import pl from "@i18n/pl.json";
import mx from "@i18n/mx.json";

describe("historyActionIcon", () => {
  it("maps each known action to its distinct icon", () => {
    expect(historyActionIcon("create")).toBe("plus-circle");
    expect(historyActionIcon("update")).toBe("pencil");
    expect(historyActionIcon("delete")).toBe("trash");
    expect(historyActionIcon("restore")).toBe("refresh");
    expect(historyActionIcon("read")).toBe("eye");
    expect(historyActionIcon("notify")).toBe("mail");
  });

  it("falls back to a generic icon for an unknown action", () => {
    expect(historyActionIcon("something_new")).toBe("info-circle");
  });
});

describe("historyActionColor", () => {
  it("maps each known action to a distinct Vuetify color", () => {
    expect(historyActionColor("create")).toBe("success");
    expect(historyActionColor("update")).toBe("info");
    expect(historyActionColor("delete")).toBe("error");
    expect(historyActionColor("restore")).toBe("warning");
  });

  it("falls back to a real themed color (never the unthemed default) for read and any unknown action", () => {
    expect(historyActionColor("read")).toBe("secondary");
    expect(historyActionColor("something_new")).toBe("secondary");
  });
});

describe("historyEntityTypeLabel", () => {
  const t = (key: string) =>
    ({
      "app.history.entityType.Patient": "Patient",
      "app.history.entityType.SleepStudy": "Sleep Study",
    })[key] ?? key;

  it("humanizes a known entity_type via i18n", () => {
    expect(historyEntityTypeLabel(t, "Patient")).toBe("Patient");
    expect(historyEntityTypeLabel(t, "SleepStudy")).toBe("Sleep Study");
  });

  it("falls back to readable words when no translation exists", () => {
    expect(historyEntityTypeLabel(t, "SomeFutureEntity")).toBe(
      "Some future entity",
    );
  });
});

describe("app.history.entityType i18n parity", () => {
  const messages: Record<string, Record<string, unknown>> = { en, pl, mx };
  const entityTypes = [
    "Patient",
    "Practitioner",
    "Organization",
    "SleepStudy",
    "TreatmentPlan",
  ];

  it("has a non-empty label for every known entity_type in every supported locale", () => {
    for (const [locale, dict] of Object.entries(messages)) {
      for (const entityType of entityTypes) {
        const key = `app.history.entityType.${entityType}`;
        expect(dict[key], `missing ${locale}: ${key}`).toBeDefined();
        expect(typeof dict[key]).toBe("string");
        expect((dict[key] as string).length).toBeGreaterThan(0);
      }
    }
  });
});

// Real English copy with {param} interpolation — same contract as vue-i18n's t().
const tEn = (key: string, params?: unknown): string => {
  const raw = (en as Record<string, string>)[key];
  if (raw === undefined) return key;
  const p = (params ?? {}) as Record<string, unknown>;
  return raw.replace(/\{(\w+)\}/g, (_, name: string) =>
    String(p[name] ?? `{${name}}`),
  );
};

describe("historyFieldChanges", () => {
  it("lists only fields whose value actually changed on an update", () => {
    const changes = historyFieldChanges({
      action: "update",
      entity_type: "Organization",
      entity_before: {
        id: "o1",
        name: "Clinic A",
        status: "active",
        region: "PL",
      },
      entity_after: {
        id: "o1",
        name: "Clinic B",
        status: "active",
        region: "PL",
      },
    });
    expect(changes).toEqual([
      { field: "name", before: "Clinic A", after: "Clinic B" },
    ]);
  });

  it("never surfaces record identifiers as changes", () => {
    const changes = historyFieldChanges({
      action: "create",
      entity_type: "SleepStudy",
      entity_before: null,
      entity_after: { patient_id: "p1", status: "ordered" },
    });
    expect(changes.map((c) => c.field)).toEqual(["status"]);
  });

  it("records the last known values on a delete", () => {
    const changes = historyFieldChanges({
      action: "delete",
      entity_type: "TreatmentPlan",
      entity_before: { type: "cpap", status: "in_progress" },
      entity_after: null,
    });
    expect(changes).toEqual([
      { field: "type", before: "cpap", after: null },
      { field: "status", before: "in_progress", after: null },
    ]);
  });
});

describe("historyValueLabel", () => {
  it("renders stored status and type codes in the reader's language, per entity type", () => {
    expect(
      historyValueLabel(tEn, "SleepStudy", "status", "device_shipped"),
    ).toBe("Device shipped");
    expect(historyValueLabel(tEn, "TreatmentPlan", "status", "on_hold")).toBe(
      "On hold",
    );
    expect(historyValueLabel(tEn, "Patient", "status", "follow_up")).toBe(
      en["app.patients.filters.statusFollowUp"],
    );
    expect(
      historyValueLabel(tEn, "Practitioner", "status", "pending_approval"),
    ).toBe("Pending approval");
    expect(historyValueLabel(tEn, "Organization", "type", "hospital")).toBe(
      en["user.hco.filters.typeHospital"],
    );
    expect(
      historyValueLabel(tEn, "TreatmentPlan", "type", "dental_appliance"),
    ).toBe("Dental appliance");
  });

  it("resolves specialty codes through the tenant lookup, falling back to the code", () => {
    const lookups = {
      specialty: (code: string) => (code === "ent" ? "ENT" : undefined),
    };
    expect(
      historyValueLabel(
        tEn,
        "Practitioner",
        "primary_specialty",
        "ent",
        lookups,
      ),
    ).toBe("ENT");
    expect(
      historyValueLabel(
        tEn,
        "Practitioner",
        "primary_specialty",
        "custom_code",
        lookups,
      ),
    ).toBe("custom_code");
  });

  it("resolves region codes through the tenant region lookup, falling back to the code", () => {
    const lookups = {
      region: (code: string) => (code === "PL-MZ" ? "Mazowieckie" : undefined),
    };
    expect(historyValueLabel(tEn, "Patient", "region", "PL-MZ", lookups)).toBe(
      "Mazowieckie",
    );
    expect(
      historyValueLabel(tEn, "Patient", "region", "XX-UNKNOWN", lookups),
    ).toBe("XX-UNKNOWN");
  });

  it("says 'Not set' for empty values instead of a bare dash", () => {
    expect(historyValueLabel(tEn, "Organization", "region", null)).toBe(
      "Not set",
    );
    expect(historyValueLabel(tEn, "Organization", "region", "")).toBe(
      "Not set",
    );
  });

  it("shows appointment times as a date in the clinic's zone, statuses and email kinds in words (CORE-133)", () => {
    const lookups = {
      dateTime: (iso: string, zone?: string) =>
        new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          dateStyle: "short",
          timeStyle: "short",
        }).format(new Date(iso)),
    };
    expect(
      historyValueLabel(
        tEn,
        "Appointment",
        "start_at",
        "2031-01-02T21:00:00.000Z",
        lookups,
        "America/Mexico_City",
      ),
    ).toBe("02/01/2031, 15:00");
    expect(historyValueLabel(tEn, "Appointment", "status", "no_show")).toBe(
      "No-show",
    );
    // CORE-137: an event reads like the planner form, never as a raw FHIR code.
    expect(historyValueLabel(tEn, "Encounter", "status", "scheduled")).toBe(
      "Scheduled",
    );
    expect(historyValueLabel(tEn, "Encounter", "type", "visit")).toBe(
      "Face-to-face",
    );
    expect(historyValueLabel(tEn, "Encounter", "type", "call")).toBe(
      "Video call",
    );
    expect(historyValueLabel(tEn, "Encounter", "type", "congress")).toBe(
      "congress",
    );
    expect(historyValueLabel(tEn, "Appointment", "kind", "booked")).toBe(
      "booking confirmation",
    );
  });

  it("never lists the stored zone as a change of its own", () => {
    expect(
      historyFieldChanges({
        action: "create",
        entity_type: "Appointment",
        entity_before: null,
        entity_after: { status: "scheduled", timezone: "America/Mexico_City" },
      }).map((c) => c.field),
    ).toEqual(["status"]);
  });

  it("shows unknown codes as-is (fail visible)", () => {
    expect(
      historyValueLabel(tEn, "SleepStudy", "status", "brand_new_status"),
    ).toBe("brand_new_status");
  });
});

describe("historyHeadline", () => {
  it("reads a single status change as one plain sentence naming the new status", () => {
    const headline = historyHeadline(tEn, {
      action: "update",
      entity_type: "SleepStudy",
      entity_before: { status: "ordered" },
      entity_after: { status: "device_shipped" },
    });
    expect(headline).toBe("Sleep study status changed to Device shipped");
  });

  it("uses a per-entity sentence for every other action", () => {
    expect(
      historyHeadline(tEn, {
        action: "create",
        entity_type: "Patient",
        entity_before: null,
        entity_after: { status: "active" },
      }),
    ).toBe("Patient record created");
    expect(
      historyHeadline(tEn, {
        action: "read",
        entity_type: "Practitioner",
        entity_before: null,
        entity_after: null,
      }),
    ).toBe("Doctor profile viewed");
  });

  it("reads bookings, emails, encounters and questionnaire links as plain sentences (CORE-133)", () => {
    const h = (
      action: string,
      entity_type: string,
      entity_after: Record<string, unknown> | null = null,
      entity_before: Record<string, unknown> | null = null,
    ) =>
      historyHeadline(tEn, {
        action,
        entity_type,
        entity_before,
        entity_after,
      });
    expect(h("create", "Appointment", { status: "scheduled" })).toBe(
      "Appointment booked",
    );
    expect(
      h(
        "update",
        "Appointment",
        { start_at: "2031-01-02T10:00:00.000Z" },
        { start_at: "2031-01-01T10:00:00.000Z" },
      ),
    ).toBe("Appointment changed");
    expect(
      h(
        "update",
        "Appointment",
        { status: "cancelled" },
        { status: "scheduled" },
      ),
    ).toBe("Appointment status changed to Cancelled");
    expect(h("delete", "Appointment")).toBe("Appointment deleted");
    expect(
      h("notify", "Appointment", { channel: "email", kind: "reminder" }),
    ).toBe("Email to the patient: reminder");
    expect(h("create", "Encounter")).toBe("Event created");
    expect(h("create", "QuestionnaireRequest")).toBe(
      "Questionnaire link created",
    );
  });

  it("every new headline exists in every language", () => {
    const keys = [
      "app.history.headline.Appointment.create",
      "app.history.headline.Appointment.update",
      "app.history.headline.Appointment.delete",
      "app.history.headline.Appointment.notify",
      "app.history.statusChanged.Appointment",
      "app.history.headline.Encounter.create",
      "app.history.headline.Encounter.update",
      "app.history.headline.QuestionnaireRequest.create",
      "app.history.headline.QuestionnaireRequest.update",
      "app.history.emailKind.booked",
      "app.history.emailKind.rescheduled",
      "app.history.emailKind.cancelled",
      "app.history.emailKind.ask",
      "app.history.emailKind.reminder",
      "app.history.emailKind.today",
      "app.history.field.start_at",
      "app.history.field.end_at",
      "app.history.field.kind",
      "app.history.field.channel",
      "app.history.field.expires_at",
    ];
    for (const [locale, dict] of Object.entries({ en, pl, mx } as Record<
      string,
      Record<string, unknown>
    >)) {
      for (const key of keys)
        expect(dict[key], `missing ${locale}: ${key}`).toEqual(
          expect.any(String),
        );
    }
  });

  it("falls back to action + entity label for an unknown entity type", () => {
    expect(
      historyHeadline(tEn, {
        action: "update",
        entity_type: "Invoice",
        entity_before: null,
        entity_after: null,
      }),
    ).toBe("Updated: Invoice");
  });

  it("flags when the headline already states the only change", () => {
    const statusOnly = {
      action: "update",
      entity_type: "SleepStudy",
      entity_before: { status: "a" },
      entity_after: { status: "b" },
    };
    const twoFields = {
      action: "update",
      entity_type: "Organization",
      entity_before: { status: "a", name: "x" },
      entity_after: { status: "b", name: "y" },
    };
    expect(historyHeadlineCoversChanges(statusOnly)).toBe(true);
    expect(historyHeadlineCoversChanges(twoFields)).toBe(false);
  });
});

describe("isClinicalHistoryEntry", () => {
  it("marks sleep studies and treatment plans as clinical, everything else as administrative", () => {
    expect(isClinicalHistoryEntry({ entity_type: "SleepStudy" })).toBe(true);
    expect(isClinicalHistoryEntry({ entity_type: "TreatmentPlan" })).toBe(true);
    expect(isClinicalHistoryEntry({ entity_type: "Patient" })).toBe(false);
    expect(isClinicalHistoryEntry({ entity_type: "Organization" })).toBe(false);
  });
});

describe("groupHistoryByDay / historyDayLabel", () => {
  it("groups entries by local calendar day, preserving newest-first order", () => {
    const groups = groupHistoryByDay([
      { id: "a", created_at: new Date(2026, 8, 24, 15, 0).toISOString() },
      { id: "b", created_at: new Date(2026, 8, 24, 9, 0).toISOString() },
      { id: "c", created_at: new Date(2026, 8, 20, 12, 0).toISOString() },
    ]);
    expect(groups.map((g) => g.key)).toEqual(["2026-09-24", "2026-09-20"]);
    expect(groups[0].entries.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("labels today and yesterday in words, older days with a full localized date", () => {
    const now = new Date(2026, 8, 24, 12, 0);
    expect(historyDayLabel(tEn, new Date(2026, 8, 24, 8, 0), now, "en")).toBe(
      "Today",
    );
    expect(historyDayLabel(tEn, new Date(2026, 8, 23, 23, 59), now, "en")).toBe(
      "Yesterday",
    );
    expect(historyDayLabel(tEn, new Date(2026, 8, 20, 12, 0), now, "en")).toBe(
      "Sunday, September 20",
    );
    expect(
      historyDayLabel(tEn, new Date(2025, 8, 20, 12, 0), now, "en"),
    ).toContain("2025");
  });
});

describe("history sentence i18n parity", () => {
  const messages: Record<string, Record<string, unknown>> = { en, pl, mx };
  const entityTypes = [
    "Patient",
    "Practitioner",
    "Organization",
    "SleepStudy",
    "TreatmentPlan",
  ];
  const actions = ["create", "update", "delete", "restore", "read"];

  it("has a headline for every entity type × action and a status sentence per entity type, in every locale", () => {
    for (const [locale, dict] of Object.entries(messages)) {
      for (const entityType of entityTypes) {
        for (const action of actions) {
          expect(
            dict[`app.history.headline.${entityType}.${action}`],
            `missing ${locale} headline ${entityType}.${action}`,
          ).toBeTruthy();
        }
        const status = dict[`app.history.statusChanged.${entityType}`];
        expect(
          status,
          `missing ${locale} statusChanged.${entityType}`,
        ).toBeTruthy();
        expect(status as string).toContain("{status}");
      }
    }
  });
});

// CORE-160: the patient's own answers and the clinical entries read as sentences, with the patient as author.
describe("patient answers and clinical entries (CORE-160)", () => {
  const h = (
    action: string,
    entity_type: string,
    entity_after: Record<string, unknown> | null = null,
    entity_before: Record<string, unknown> | null = null,
  ) =>
    historyHeadline(tEn, { action, entity_type, entity_before, entity_after });

  it("says what the patient answered from the appointment email", () => {
    expect(
      h(
        "update",
        "Appointment",
        { patient_response: "confirmed" },
        { patient_response: null },
      ),
    ).toBe("Patient confirmed the appointment");
    expect(
      h(
        "update",
        "Appointment",
        { patient_response: "cannot_attend" },
        { patient_response: "confirmed" },
      ),
    ).toBe("Patient can't attend the appointment");
    expect(
      historyHeadlineCoversChanges({
        action: "update",
        entity_type: "Appointment",
        entity_before: null,
        entity_after: { patient_response: "confirmed" },
      }),
    ).toBe(true);
  });

  it("says the patient stopped appointment emails", () => {
    expect(h("update", "Patient", { appointment_emails: "stopped" })).toBe(
      "Patient stopped appointment emails",
    );
  });

  it("names the new primary doctor", () => {
    expect(
      h(
        "update",
        "Patient",
        { status: "active", practitioner: "Dr. Ana Ruiz" },
        { status: "active", practitioner: "Dr. Luis Paz" },
      ),
    ).toBe("Primary doctor changed to Dr. Ana Ruiz");
  });

  it("reads care team, consent, clinical forms, documents and device orders as sentences", () => {
    expect(
      h("create", "PatientCareTeam", {
        practitioner: "Dr. Ana Ruiz",
        source: "manual",
      }),
    ).toBe("Doctor added to the care team");
    expect(h("delete", "PatientCareTeam")).toBe(
      "Doctor removed from the care team",
    );
    expect(h("create", "Consent", { purpose: "informedConsent" })).toBe(
      "Consent signed",
    );
    expect(h("create", "MedicalHistoryQuestionnaire")).toBe(
      "Medical history filled in",
    );
    expect(h("create", "StopBangScreening")).toBe(
      "STOP-BANG screening filled in",
    );
    expect(h("create", "OralExam")).toBe("Oral exam recorded");
    expect(h("create", "TmjExam")).toBe("TMJ exam recorded");
    expect(
      h("create", "FileAttachment", { document_type: "study_upload" }),
    ).toBe("Document uploaded");
    expect(h("delete", "FileAttachment")).toBe("Document deleted");
    expect(h("create", "PartnerOrder")).toBe("Device order sent");
    expect(h("status_change", "PartnerOrder")).toBe(
      "Device order status updated",
    );
    expect(h("comment", "PartnerOrder")).toBe(
      "Comment added to the device order",
    );
    expect(h("notify", "QuestionnaireRequest")).toBe(
      "Email sent to the patient",
    );
  });

  it("renders care team source and consent purpose in words, never the code", () => {
    expect(
      historyValueLabel(tEn, "PatientCareTeam", "source", "former_primary"),
    ).toBe("former primary doctor");
    expect(
      historyValueLabel(tEn, "Consent", "purpose", "informedConsent"),
    ).toBe("Informed consent");
  });

  it("marks consent, clinical forms and documents as clinical", () => {
    for (const entity_type of [
      "Consent",
      "MedicalHistoryQuestionnaire",
      "StopBangScreening",
      "OralExam",
      "TmjExam",
      "FileAttachment",
    ]) {
      expect(isClinicalHistoryEntry({ entity_type }), entity_type).toBe(true);
    }
  });

  it("names the patient as author when they acted from a link, else the user or the system", () => {
    expect(historyActorLabel(tEn, { user_name: null, actor: "patient" })).toBe(
      "Patient",
    );
    expect(historyActorLabel(tEn, { user_name: "Ana Ruiz", actor: null })).toBe(
      "Ana Ruiz",
    );
    expect(historyActorLabel(tEn, { user_name: null, actor: null })).toBe(
      "System",
    );
  });

  it("has every new headline in every locale", () => {
    const messages: Record<string, Record<string, unknown>> = { en, pl, mx };
    const keys = Object.keys(en).filter((k) =>
      /^app\.history\.(patientResponse|appointmentEmails|primaryDoctorChanged|careTeamSource|consentPurpose|actor\.patient)/.test(
        k,
      ),
    );
    expect(keys.length).toBeGreaterThan(5);
    for (const [locale, dict] of Object.entries(messages)) {
      for (const key of keys)
        expect(dict[key], `missing ${locale}: ${key}`).toBeTruthy();
    }
  });
});

// NEO-292: modern history timeline
describe("NEO-292 history categories", () => {
  const e = (
    entity_type: string,
    action = "create",
    after: Record<string, unknown> | null = {},
  ) => ({
    action,
    entity_type,
    entity_before: null,
    entity_after: after,
  });

  it("@NEO-292 AC6 maps every entity type to a category; unknown ones are raw data changes", () => {
    expect(historyCategory(e("Appointment"))).toBe("visits");
    expect(historyCategory(e("Encounter"))).toBe("visits");
    expect(historyCategory(e("SleepStudy"))).toBe("studies");
    expect(historyCategory(e("FileAttachment"))).toBe("studies");
    expect(historyCategory(e("TreatmentPlan"))).toBe("treatment");
    expect(historyCategory(e("PartnerOrder"))).toBe("orders");
    expect(historyCategory(e("QuestionnaireRequest"))).toBe("emails");
    expect(historyCategory(e("Appointment", "notify"))).toBe("emails");
    expect(historyCategory(e("Patient", "update"))).toBe("data");
    expect(historyCategory(e("SomethingNew"))).toBe("data");
  });
});

describe("NEO-292 unknown field never leaks raw value", () => {
  it("@NEO-292 AC2 unknown field name reads as a humanized label, not snake_case", () => {
    expect(historyFieldLabel(tEn, "preferred_contact_hour")).toBe(
      "Preferred contact hour",
    );
  });

  it("@NEO-292 AC2 unknown entity type reads as words, not a class name", () => {
    expect(historyEntityTypeLabel(tEn, "SomeFutureEntity")).toBe(
      "Some future entity",
    );
  });

  it("@NEO-292 AC2 object and UUID values never show as JSON or a raw id", () => {
    const uuid = "3f2b8c1e-9d4a-4e7b-a1c2-0123456789ab";
    const object = historyValueLabel(tEn, "Patient", "mystery", {
      a: 1,
      b: [2],
    });
    const ref = historyValueLabel(tEn, "Patient", "mystery", uuid);
    expect(object).toBe(tEn("app.history.value.complex"));
    expect(object).not.toContain("{");
    expect(ref).toBe(tEn("app.history.value.reference"));
    expect(ref).not.toContain(uuid.slice(0, 8));
  });

  it("@NEO-292 AC2 an unknown entry reads as a sentence, never 'update SleepStudy'", () => {
    const headline = historyHeadline(tEn, {
      action: "update",
      entity_type: "SleepStudyWidget",
      entity_before: { a: 1 },
      entity_after: { a: 2 },
    });
    expect(headline).toBe("Updated: Sleep study widget");
  });
});

describe("NEO-292 dates formatted per locale", () => {
  const iso = "2026-03-05T14:30:00Z";

  it("@NEO-292 AC8 formats the same instant differently for PL, MX and EN", () => {
    const pl = historyDateTime(iso, "pl-PL", "UTC");
    const mx = historyDateTime(iso, "es-MX", "UTC");
    const gb = historyDateTime(iso, "en-GB", "UTC");
    expect(pl).toContain("mar");
    expect(mx.toLowerCase()).toContain("mar");
    expect(new Set([pl, mx, gb]).size).toBe(3);
  });
});

describe("NEO-292 i18n parity for the new history keys", () => {
  it("@NEO-292 AC4 every new key exists in en, pl and mx", () => {
    const prefixes = [
      "app.history.milestones.",
      "app.history.headline.generic.",
      "app.history.value.complex",
      "app.history.value.reference",
    ];
    const enKeys = Object.keys(en).filter((k) =>
      prefixes.some((p) => k.startsWith(p)),
    );
    expect(enKeys.length).toBeGreaterThan(10);
    for (const [name, dict] of Object.entries({ pl, mx })) {
      for (const key of enKeys)
        expect(
          (dict as Record<string, string>)[key],
          `${name} missing ${key}`,
        ).toBeTruthy();
    }
  });
});

describe("NEO-292 historyFacts", () => {
  const appointment = {
    action: "create",
    entity_type: "Appointment",
    entity_before: null,
    entity_after: {
      start_at: "2026-03-10T09:30:00Z",
      channel: "phone",
      patient_response: "confirmed",
    },
  };

  it("@NEO-292 AC9 an appointment shows its time, channel and the patient's answer", () => {
    const facts = historyFacts(tEn, appointment, {}, "UTC");
    expect(facts.map((f) => f.field)).toEqual([
      "start_at",
      "channel",
      "patient_response",
    ]);
    expect(facts[0].label).toBe("Start");
    expect(facts.every((f) => f.value.length > 0)).toBe(true);
  });

  it("@NEO-292 AC9 a UUID value is skipped, never shown", () => {
    const facts = historyFacts(tEn, {
      action: "create",
      entity_type: "Patient",
      entity_before: null,
      entity_after: {
        practitioner: "3f2b8c1e-9d4a-4e7b-a1c2-0123456789ab",
        region: "MX",
      },
    });
    expect(facts.map((f) => f.field)).toEqual(["region"]);
  });

  it("@NEO-292 AC9 an unknown entity type has no facts", () => {
    expect(
      historyFacts(tEn, {
        action: "create",
        entity_type: "Mystery",
        entity_before: null,
        entity_after: { a: 1 },
      }),
    ).toEqual([]);
  });
});
