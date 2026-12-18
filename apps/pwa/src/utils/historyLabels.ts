/**
 * Pure presentation logic for EntityHistoryPanel.vue's audit timeline: action →
 * icon/color, entity_type → label, audit field diffs → humanized sentences, and
 * day grouping. Same icon/color-mapping convention as hcoLabels.ts/hcpLabels.ts.
 * `action` values come from audit_log rows written by apps/api/src/queries/
 * auditLog.ts (create/update/delete/read/restore); the fields that can ever
 * appear in entity_before/entity_after are bounded by AUDIT_FIELD_ALLOWLIST there.
 */
import type AppIcon from "../components/AppIcon.vue";
import { patientStatusLabel } from "./patientStatus";
import { hcoStatusLabel, hcoTypeLabel } from "./hcoLabels";

type Translate = (key: string, ...params: unknown[]) => string;
type AppIconName = InstanceType<typeof AppIcon>["$props"]["name"];

export interface HistoryEntryLike {
  action: string;
  entity_type: string;
  entity_before: Record<string, unknown> | null;
  entity_after: Record<string, unknown> | null;
}

export interface HistoryFieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

/** Resolves tenant-configurable lookup codes (specialty, region) the util can't know statically. */
export interface HistoryValueLookups {
  specialty?: (code: string) => string | undefined;
  region?: (code: string) => string | undefined;
  /** Formats a stored instant in `zone` (the appointment's clinic zone) or the reader's own (CORE-133). */
  dateTime?: (iso: string, zone?: string) => string;
}

const DATE_TIME_FIELDS: ReadonlySet<string> = new Set([
  "start_at",
  "end_at",
  "expires_at",
]);

export function historyActionIcon(action: string): AppIconName {
  switch (action) {
    case "create":
      return "plus-circle";
    case "update":
      return "pencil";
    case "delete":
      return "trash";
    case "restore":
      return "refresh";
    case "read":
      return "eye";
    case "notify":
      return "mail";
    case "comment":
      return "message";
    case "status_change":
      return "pencil";
    default:
      return "info-circle";
  }
}

// A real Vuetify theme color for every case (never the unthemed "default"
// token) — the dot uses the matching `bg-*` class, whose on-color keeps the
// icon legible in both light and dark mode.
export function historyActionColor(action: string): string {
  switch (action) {
    case "create":
      return "success";
    case "update":
      return "info";
    case "delete":
      return "error";
    case "restore":
      return "warning";
    case "read":
      return "secondary";
    default:
      return "secondary";
  }
}

function translateOr(
  t: Translate,
  key: string,
  fallback: string,
  params?: Record<string, unknown>,
): string {
  const translated = params ? t(key, params) : t(key);
  return translated === key ? fallback : translated;
}

// snake_case DB value → camelCase i18n key segment ("device_shipped" → "deviceShipped").
function camelKey(value: string): string {
  return value.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

// `entity_type` is the audit_log row's model name. Falls back to the raw value
// for any type not yet covered here (fail visible, not fail silent).
export function historyEntityTypeLabel(
  t: Translate,
  entityType: string,
): string {
  return translateOr(
    t,
    `app.history.entityType.${entityType}`,
    humanizeIdentifier(entityType),
  );
}

/** "SomeFutureEntity" / "preferred_contact_hour" → "Some future entity" / "Preferred contact hour". */
function humanizeIdentifier(raw: string): string {
  const words = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type HistoryCategory =
  "visits" | "studies" | "treatment" | "orders" | "emails" | "data";

const VISIT_TYPES: ReadonlySet<string> = new Set(["Appointment", "Encounter"]);
const STUDY_TYPES: ReadonlySet<string> = new Set([
  "SleepStudy",
  "FileAttachment",
  "Consent",
  "StopBangScreening",
  "SignedDocument",
  "DocumentReference",
  "MedicalHistoryQuestionnaire",
  "OralExam",
  "TmjExam",
]);
const ORDER_TYPES: ReadonlySet<string> = new Set([
  "PartnerOrder",
  "DeviceOrderReconciliation",
  "OrthoApneaTransactionLog",
]);

/** Which group an entry belongs to; anything unknown is "data" (a raw data change, hidden from the doctor list). */
export function historyCategory(
  entry: Pick<HistoryEntryLike, "action" | "entity_type">,
): HistoryCategory {
  if (entry.entity_type === "QuestionnaireRequest" || entry.action === "notify")
    return "emails";
  if (VISIT_TYPES.has(entry.entity_type)) return "visits";
  if (STUDY_TYPES.has(entry.entity_type)) return "studies";
  if (entry.entity_type === "TreatmentPlan") return "treatment";
  if (ORDER_TYPES.has(entry.entity_type)) return "orders";
  return "data";
}

/** Date and time in the reader's language (Intl), e.g. "5 mar 2026, 14:30". */
export function historyDateTime(
  iso: string,
  locale: string,
  zone?: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(zone ? { timeZone: zone } : {}),
  }).format(new Date(iso));
}

/**
 * Sleep studies and treatment plans are the clinical events on a patient's
 * record — everything else (status, territory, profile edits) is administrative.
 * The timeline emphasizes clinical entries so they aren't lost among edits.
 */
const CLINICAL_ENTITY_TYPES: ReadonlySet<string> = new Set([
  "SleepStudy",
  "TreatmentPlan",
  // CORE-160: signed consent, clinical forms and uploaded study documents.
  "Consent",
  "MedicalHistoryQuestionnaire",
  "StopBangScreening",
  "OralExam",
  "TmjExam",
  "FileAttachment",
]);

export function isClinicalHistoryEntry(
  entry: Pick<HistoryEntryLike, "entity_type">,
): boolean {
  return CLINICAL_ENTITY_TYPES.has(entry.entity_type);
}

// Record identifiers: the entry itself already says which record it's about,
// so a raw UUID "change" carries no meaning for the reader. `timezone` only
// says how to show an appointment's times (CORE-133).
const HIDDEN_FIELDS: ReadonlySet<string> = new Set([
  "id",
  "patient_id",
  "timezone",
]);

function isEmptyValue(v: unknown): boolean {
  return v === null || v === undefined || v === "";
}

/**
 * Field-level changes for one audit entry. Updates list only fields whose value
 * actually differs; creates list the initial values; deletes list the last
 * known values — so every entry states exactly what it did to the record.
 */
export function historyFieldChanges(
  entry: HistoryEntryLike,
): HistoryFieldChange[] {
  const before = entry.entity_before ?? {};
  const after = entry.entity_after ?? {};
  const keys = [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ].filter((k) => !HIDDEN_FIELDS.has(k));

  return keys
    .filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .filter((k) => !(isEmptyValue(before[k]) && isEmptyValue(after[k])))
    .map((k) => ({
      field: k,
      before: before[k] ?? null,
      after: after[k] ?? null,
    }));
}

export function historyFieldLabel(t: Translate, field: string): string {
  return translateOr(
    t,
    `app.history.field.${field}`,
    humanizeIdentifier(field),
  );
}

/** A stored audit value rendered in the reader's language, never a raw DB code. */
export function historyValueLabel(
  t: Translate,
  entityType: string,
  field: string,
  value: unknown,
  lookups: HistoryValueLookups = {},
  zone?: string,
): string {
  if (isEmptyValue(value)) return t("app.history.value.empty");
  if (typeof value !== "string")
    return typeof value === "object"
      ? t("app.history.value.complex")
      : String(value);
  if (UUID_PATTERN.test(value)) return t("app.history.value.reference");

  if (
    DATE_TIME_FIELDS.has(field) &&
    lookups.dateTime &&
    !Number.isNaN(Date.parse(value))
  )
    return lookups.dateTime(value, zone);
  if (field === "kind" && entityType === "Appointment")
    return translateOr(t, `app.history.emailKind.${value}`, value);
  if (field === "patient_response")
    return translateOr(
      t,
      `app.history.patientResponseValue.${camelKey(value)}`,
      value,
    );
  if (field === "source" && entityType === "PatientCareTeam")
    return translateOr(
      t,
      `app.history.careTeamSource.${camelKey(value)}`,
      value,
    );
  if (field === "purpose" && entityType === "Consent")
    return translateOr(t, `app.history.consentPurpose.${value}`, value);
  if (field === "document_type")
    return translateOr(t, `app.history.documentType.${camelKey(value)}`, value);

  if (field === "status") {
    switch (entityType) {
      case "Patient":
        return patientStatusLabel(t, value);
      case "Organization":
        return hcoStatusLabel(t, value);
      case "Practitioner":
        return translateOr(
          t,
          `user.hcp.filters.status${camelKey(`_${value}`)}`,
          value,
        );
      case "SleepStudy":
        return translateOr(
          t,
          `app.sleepStudies.status.${camelKey(value)}`,
          value,
        );
      case "TreatmentPlan":
        return translateOr(
          t,
          `app.treatmentPlans.status.${camelKey(value)}`,
          value,
        );
      case "Appointment":
      case "Encounter":
        return translateOr(t, `user.appointments.status.${value}`, value);
    }
  }
  if (field === "type") {
    if (entityType === "Organization") return hcoTypeLabel(t, value);
    if (entityType === "TreatmentPlan")
      return translateOr(
        t,
        `app.treatmentPlans.type.${camelKey(value)}`,
        value,
      );
    // CORE-137: an event's FHIR type reads as the planner's form does (visit = face-to-face, call = video).
    if (entityType === "Encounter") {
      const form =
        value === "visit"
          ? "typeF2f"
          : value === "call" || value === "webinar"
            ? "typeVideo"
            : null;
      return form ? t(`user.planner.form.${form}`) : value;
    }
  }
  if (field === "primary_specialty") return lookups.specialty?.(value) ?? value;
  if (field === "region") return lookups.region?.(value) ?? value;
  return value;
}

/**
 * One plain-language sentence per entry. A single status change reads as
 * "Sleep study status changed to Device shipped"; everything else as
 * "<record> <action>". Headlines are keyed per entity type and action so each
 * language gets grammatical sentences (Polish noun cases, Spanish word order)
 * instead of a word-glued "Updated SleepStudy".
 */
/**
 * CORE-160: a change of one of these fields is the whole story of the entry,
 * so it reads as its own sentence ("Patient confirmed the appointment").
 * Keyed `<entity_type>.<field>` → i18n key prefix; the value picks the
 * sentence, or fills {value} when the prefix is the whole key.
 */
const SINGLE_FIELD_HEADLINES: Record<
  string,
  { key: string; byValue: boolean }
> = {
  "Appointment.patient_response": {
    key: "app.history.patientResponse",
    byValue: true,
  },
  "Patient.appointment_emails": {
    key: "app.history.appointmentEmails",
    byValue: true,
  },
  "Patient.practitioner": {
    key: "app.history.primaryDoctorChanged",
    byValue: false,
  },
};

function singleFieldHeadline(
  t: Translate,
  entry: HistoryEntryLike,
  changes: HistoryFieldChange[],
): string {
  if (entry.action !== "update" || changes.length !== 1) return "";
  const rule =
    SINGLE_FIELD_HEADLINES[`${entry.entity_type}.${changes[0].field}`];
  const value = changes[0].after;
  if (!rule || typeof value !== "string" || value === "") return "";
  return rule.byValue
    ? translateOr(t, `${rule.key}.${camelKey(value)}`, "")
    : translateOr(t, rule.key, "", { value });
}

export function historyHeadline(
  t: Translate,
  entry: HistoryEntryLike,
  lookups: HistoryValueLookups = {},
): string {
  const changes = historyFieldChanges(entry);
  const single = singleFieldHeadline(t, entry, changes);
  if (single) return single;
  if (
    entry.action === "update" &&
    changes.length === 1 &&
    changes[0].field === "status"
  ) {
    const status = historyValueLabel(
      t,
      entry.entity_type,
      "status",
      changes[0].after,
      lookups,
    );
    const key = `app.history.statusChanged.${entry.entity_type}`;
    const sentence = translateOr(t, key, "", { status });
    if (sentence) return sentence;
  }
  const entity = historyEntityTypeLabel(t, entry.entity_type);
  const fallback = translateOr(
    t,
    `app.history.headline.generic.${entry.action}`,
    `${humanizeIdentifier(entry.action)}: ${entity}`,
    { entity },
  );
  // An email entry names which email it was ("reminder", "booking confirmation") — CORE-133.
  const kind = entry.entity_after?.kind;
  const params =
    typeof kind === "string"
      ? { kind: historyValueLabel(t, entry.entity_type, "kind", kind, lookups) }
      : undefined;
  return translateOr(
    t,
    `app.history.headline.${entry.entity_type}.${entry.action}`,
    fallback,
    params,
  );
}

/** Whether the headline already states the entry's only change (no need to repeat it inline). */
export function historyHeadlineCoversChanges(entry: HistoryEntryLike): boolean {
  const changes = historyFieldChanges(entry);
  if (entry.action !== "update" || changes.length !== 1) return false;
  return (
    changes[0].field === "status" ||
    `${entry.entity_type}.${changes[0].field}` in SINGLE_FIELD_HEADLINES
  );
}

/** Who did it: the staff member, the patient (from an email / QR link, CORE-160), else the system. */
export function historyActorLabel(
  t: Translate,
  entry: { user_name: string | null; actor?: string | null },
): string {
  if (entry.user_name) return entry.user_name;
  return entry.actor === "patient"
    ? t("app.history.actor.patient")
    : t("app.history.actor.system");
}

export interface HistoryDayGroup<T> {
  /** Local calendar day, YYYY-MM-DD — stable key for rendering. */
  key: string;
  date: Date;
  entries: T[];
}

function localDayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Groups entries by the reader's local calendar day, preserving input order. */
export function groupHistoryByDay<T extends { created_at: string }>(
  entries: T[],
): HistoryDayGroup<T>[] {
  const groups: HistoryDayGroup<T>[] = [];
  for (const entry of entries) {
    const date = new Date(entry.created_at);
    const key = localDayKey(date);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, date, entries: [entry] });
  }
  return groups;
}

export function historyDayLabel(
  t: Translate,
  date: Date,
  now: Date,
  locale: string,
): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (localDayKey(date) === localDayKey(now)) return t("app.history.today");
  if (localDayKey(date) === localDayKey(yesterday))
    return t("app.history.yesterday");
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
}

export interface HistoryFact {
  field: string;
  label: string;
  value: string;
}

/** Fields worth surfacing as at-a-glance facts, per entity type, in display order. */
const FACT_FIELDS: Readonly<Record<string, readonly string[]>> = {
  Appointment: ["start_at", "channel", "patient_response"],
  Encounter: ["type"],
  Patient: ["region"],
  Consent: ["purpose"],
  FileAttachment: ["document_type"],
  Practitioner: ["primary_specialty", "region"],
  Organization: ["type", "primary_specialty", "region"],
};

const MAX_FACTS = 3;

/**
 * Up to three label/value pairs read from the entry's resulting record, so an entry whose
 * headline already covers the change still shows concrete details (kind, channel, time ...).
 * Fields the headline states on its own, and reference-only values, are skipped.
 */
export function historyFacts(
  t: Translate,
  entry: HistoryEntryLike,
  lookups: HistoryValueLookups = {},
  zone?: string,
): HistoryFact[] {
  const fields = FACT_FIELDS[entry.entity_type];
  const record = entry.entity_after ?? entry.entity_before;
  if (!fields || !record) return [];
  const covered = historyHeadlineCoversChanges(entry)
    ? new Set(historyFieldChanges(entry).map((c) => c.field))
    : new Set<string>();
  const reference = t("app.history.value.reference");
  const facts: HistoryFact[] = [];
  for (const field of fields) {
    if (facts.length >= MAX_FACTS) break;
    if (covered.has(field) || isEmptyValue(record[field])) continue;
    const value = historyValueLabel(
      t,
      entry.entity_type,
      field,
      record[field],
      lookups,
      zone,
    );
    if (value === reference) continue;
    facts.push({ field, label: historyFieldLabel(t, field), value });
  }
  return facts;
}
