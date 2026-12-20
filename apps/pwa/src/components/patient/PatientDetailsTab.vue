<template>
  <div class="patient-details">
    <p v-if="consentWithdrawnAt" class="patient-details__banner" role="alert" data-testid="consent-withdrawn">
      <AppIcon name="info-circle" class="patient-details__banner-icon" />
      {{ t("app.patients.detail.consentWithdrawn", { date: formatDate(consentWithdrawnAt) }) }}
    </p>

    <!-- NEO-338: the patient's pending visit request, answered in one tap. -->
    <PatientVisitRequests :patient-id="patient.id" :active="active" @answered="invalidatePatient(patient.id)" />
    <PatientAppInvite :patient-id="patient.id" :email="patient.email" />

    <!-- A: what you read in five seconds. Each tile shows only when it has something to say. -->
    <section v-if="tiles.length" class="patient-details__tiles" :aria-label="t('app.patients.detail.summaryLabel')" data-testid="summary-strip">
      <template v-for="tile in tiles" :key="tile.key">
        <!-- CORE-162: the next visit is a wider tile with its own actions. -->
        <NextVisitTile
          v-if="tile.key === 'appointment' && nextVisitView"
          v-bind="nextVisitView"
          :label="tile.label"
          :busy="completing"
          @open="tile.open?.()"
          @reschedule="rescheduleNextVisit"
          @complete="confirmComplete = true"
        />
        <!-- Nothing booked: the same slot, empty, offers to book (CORE-162). -->
        <NextVisitEmptyTile v-else-if="tile.key === 'appointment'" :label="tile.label" @book="emit('book')" />
        <component
          :is="tile.tab || tile.open ? 'button' : 'div'"
          v-else
          :type="tile.tab || tile.open ? 'button' : undefined"
          class="patient-details__tile"
          :class="{ 'patient-details__tile--link': tile.tab || tile.open }"
          :data-testid="`tile-${tile.key}`"
          @click="tile.tab ? emit('open-tab', tile.tab) : tile.open?.()"
        >
          <span class="patient-details__tile-key">{{ tile.label }}</span>
          <span class="patient-details__tile-value" :title="tile.value">{{ tile.value }}</span>
          <AhiScaleBar v-if="tile.ahi != null" :ahi="tile.ahi" thin class="patient-details__tile-scale" />
          <span v-if="tile.sub" class="patient-details__tile-sub">{{ tile.sub }}</span>
        </component>
      </template>
    </section>

    <!-- C: every field in a named group of label · value rows. -->
    <div class="patient-details__groups">
      <section class="patient-details__group" aria-labelledby="pd-clinical">
        <h3 id="pd-clinical" class="patient-details__group-title">{{ t("app.patients.detail.groups.clinical") }}</h3>
        <dl class="patient-details__rows">
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.ahiBaseline") }}</dt>
            <dd>{{ patient.ahi_baseline ?? "—" }}</dd>
          </div>
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.heightCm") }}</dt>
            <dd>{{ patient.height_cm != null ? t("app.patients.detail.heightValue", { cm: patient.height_cm }) : "—" }}</dd>
          </div>
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.cpapDevice") }}</dt>
            <dd>{{ patient.cpap_device ? t("app.common.yes") : t("app.common.no") }}</dd>
          </div>
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.medicalRecord") }}</dt>
            <dd>{{ patient.medical_record || "—" }}</dd>
          </div>
        </dl>
        <!-- NEO-237 D1: the latest ATM evaluation, read-only; opens its tab in the Historia clínica. -->
        <PatientTmjCard v-if="canSeeStudies" :patient-id="patient.id" @open="emit('open-study', 'tmjExam', 'document')" />
      </section>

      <section class="patient-details__group" aria-labelledby="pd-contact">
        <h3 id="pd-contact" class="patient-details__group-title">{{ t("app.patients.detail.groups.contact") }}</h3>
        <dl class="patient-details__rows">
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.phone") }}</dt>
            <dd>
              <a v-if="patient.phone" :href="`tel:${patient.phone}`" class="patient-details__link">{{ patient.phone }}</a>
              <span v-else>—</span>
            </dd>
          </div>
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.email") }}</dt>
            <dd>
              <a v-if="patient.email" :href="`mailto:${patient.email}`" class="patient-details__link">{{ patient.email }}</a>
              <span v-else>—</span>
            </dd>
          </div>
          <div v-if="summary?.preferred_name" class="patient-details__row">
            <dt>{{ t("app.patients.detail.preferredName") }}</dt>
            <dd>{{ summary.preferred_name }}</dd>
          </div>
          <div v-if="shippingAddress" class="patient-details__row">
            <dt>{{ t("app.patients.detail.shippingAddress") }}</dt>
            <dd>{{ shippingAddress }}</dd>
          </div>
        </dl>
      </section>

      <section class="patient-details__group" aria-labelledby="pd-care">
        <h3 id="pd-care" class="patient-details__group-title">{{ t("app.patients.detail.groups.care") }}</h3>
        <dl class="patient-details__rows">
          <div class="patient-details__row patient-details__row--entity">
            <dt>{{ t("app.patients.detail.practitioner") }}</dt>
            <dd>
              <EntityLink
                :to="patient.practitioner_id && canOpenHcp ? { name: 'hcp-detail', params: { id: patient.practitioner_id } } : null"
                :label="patient.practitioner_name"
                entity-type="hcp"
                :specialty="patient.practitioner_specialty"
                :details="specialtySet(patient.practitioner_specialty, patient.practitioner_specialties).details"
                :more-details="specialtySet(patient.practitioner_specialty, patient.practitioner_specialties).more"
                :avatar-size="32"
              />
            </dd>
          </div>
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.status") }}</dt>
            <dd>
              <VChip :color="patientStatusColor(patient.status)" size="small" variant="tonal">
                {{ patientStatusLabel(t, patient.status) }}
              </VChip>
            </dd>
          </div>
          <!-- NEO-256: territory is a field-force notion; a doctor has none. -->
          <div v-if="!isDoctor" class="patient-details__row" data-testid="patient-region">
            <dt>{{ t("app.patients.detail.region") }}</dt>
            <dd>{{ regionBreadcrumb }}</dd>
          </div>
          <div class="patient-details__row" data-testid="patient-country">
            <dt>{{ t("app.patients.detail.country") }}</dt>
            <dd>{{ patient.region || "—" }}</dd>
          </div>
          <div class="patient-details__row" data-testid="patient-language">
            <dt>{{ t("app.patients.detail.language") }}</dt>
            <dd>{{ patient.language ? t(`app.language.${patient.language}`) : "—" }}</dd>
          </div>
          <div v-if="patient.created_at" class="patient-details__row">
            <dt>{{ t("app.patients.detail.patientSince") }}</dt>
            <dd>{{ formatDate(patient.created_at) }}</dd>
          </div>
        </dl>
      </section>

      <!-- NEO-256: appointments and events in one list, drawn by the calendar's own day list. -->
      <section v-if="visitDays.length" class="patient-details__group patient-details__visits" aria-labelledby="pd-appointments" data-testid="patient-visits">
        <h3 id="pd-appointments" class="patient-details__group-title">{{ t("app.patients.detail.groups.appointments") }}</h3>
        <template v-for="group in visitGroups" :key="group.key">
          <h4 v-if="group.title" class="patient-details__visits-title" :data-testid="`visits-${group.key}`">{{ group.title }}</h4>
          <CalendarDayList v-for="day in group.days" :key="day.key" mode="inline" :label="day.label" :events="day.events" @open="openVisit" @resolve="resolveVisit" />
        </template>
      </section>

      <!-- CORE-132: every other HCP with access — specialty says who does what; when and how they got it (D1). -->
      <section v-if="teamMembers.length || careTeam.canAdd.value" class="patient-details__group" aria-labelledby="pd-team" data-testid="care-team">
        <h3 id="pd-team" class="patient-details__group-title">{{ t("app.patients.detail.groups.careTeam") }}</h3>
        <dl class="patient-details__rows">
          <div
            v-for="member in teamMembers"
            :key="member.practitioner_id"
            class="patient-details__row patient-details__row--member"
            :data-testid="`care-team-${member.practitioner_id}`"
          >
            <dt>{{ accessLine(member) }}</dt>
            <dd>
              <EntityLink
                :to="canOpenHcp ? { name: 'hcp-detail', params: { id: member.practitioner_id } } : null"
                :label="member.name"
                entity-type="hcp"
                :specialty="member.primary_specialty"
                :details="specialtySet(member.primary_specialty, member.specialties).details"
                :more-details="specialtySet(member.primary_specialty, member.specialties).more"
                :avatar-size="32"
              />
              <AppButton
                v-if="careTeam.canRemove.value"
                variant="text"
                size="small"
                icon
                :aria-label="t('app.patients.detail.careTeam.remove', { name: member.name })"
                :data-testid="`care-team-remove-${member.practitioner_id}`"
                @click="removing = member"
              >
                <AppIcon name="close" />
              </AppButton>
            </dd>
          </div>
          <div v-if="!teamMembers.length" class="patient-details__row">
            <dt>{{ t("app.patients.detail.careTeam.empty") }}</dt>
          </div>
          <div v-if="careTeam.canAdd.value" class="patient-details__row patient-details__row--add">
            <VAutocomplete
              v-if="adding"
              v-model="addPractitionerId"
              :items="addOptions"
              item-title="name"
              item-value="id"
              :label="t('app.patients.detail.careTeam.pickDoctor')"
              :loading="loadingOptions"
              variant="outlined"
              density="compact"
              hide-details
              autofocus
              class="patient-details__add-field"
              data-testid="care-team-pick"
            />
            <AppButton
              v-if="adding"
              color="primary"
              size="small"
              :disabled="!addPractitionerId"
              :loading="careTeam.saving.value"
              data-testid="care-team-add-confirm"
              @click="onAdd"
            >
              {{ t("app.patients.detail.careTeam.addConfirm") }}
            </AppButton>
            <AppButton v-else variant="text" size="small" data-testid="care-team-add" @click="openAdd">
              {{ t("app.patients.detail.careTeam.add") }}
            </AppButton>
          </div>
        </dl>
        <AppConfirmDialog
          :model-value="!!removing"
          :text="t('app.patients.detail.careTeam.removeConfirm', { name: removingName })"
          :secondary-label="t('app.common.cancel')"
          :secondary-color="null"
          :primary-label="t('app.patients.detail.careTeam.removeAction')"
          primary-color="error"
          :loading="careTeam.saving.value"
          @update:model-value="(open: boolean) => { if (!open) removing = null; }"
          @secondary="removing = null"
          @primary="onRemove"
        />
      </section>

      <section v-if="summary?.data_consent_at" class="patient-details__group" aria-labelledby="pd-admin">
        <h3 id="pd-admin" class="patient-details__group-title">{{ t("app.patients.detail.groups.admin") }}</h3>
        <dl class="patient-details__rows">
          <div class="patient-details__row">
            <dt>{{ t("app.patients.detail.dataConsent") }}</dt>
            <dd>{{ formatDate(summary.data_consent_at) }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <!-- CORE-159: a visit opens here, on the card — act on it without leaving the patient. -->
    <AppointmentDetailDialog
      v-model="showAppointment"
      :appointment="selectedAppointment"
      @changed="onAppointmentChanged"
      @reschedule="onReschedule"
      @book-next="onBookNext"
    />
    <AppointmentDialog
      v-model="showBooking"
      :appointment="bookingAppointment"
      :patient="bookingPatient"
      :practitioner="bookingPractitioner"
      :start-at="bookingStart"
      @saved="onVisitSaved"
    />
    <EventForm v-model="showEventForm" :initial-data="eventFormInitial" @submit="onEventFormSubmit" />
    <AppConfirmDialog
      v-model="confirmComplete"
      :text="t('app.patients.detail.nextVisit.completeConfirm')"
      :secondary-label="t('app.common.no')"
      :secondary-color="null"
      :primary-label="t('app.patients.detail.nextVisit.done')"
      @secondary="confirmComplete = false"
      @primary="completeNextVisit"
    />
  </div>
</template>

<script setup lang="ts">
import { reportCaught, reportFailedResponse } from "@api";
import { computed, defineAsyncComponent, onMounted, ref, toRef, watch } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { VAutocomplete, VChip } from "vuetify/components";
import { intlLocale } from "@i18n/language-options";
import AhiScaleBar from "../AhiScaleBar.vue";
import AppButton from "../AppButton.vue";
import AppConfirmDialog from "../AppConfirmDialog.vue";
import AppIcon from "../AppIcon.vue";
import PatientTmjCard from "./PatientTmjCard.vue";
import { onPatientChecklistUpdated, type ChecklistCategory } from "../../composables/usePatientChecklist";
import { patientKeys, usePatientPartQuery, useInvalidatePatient } from "../../composables/usePatientQueries";
import { useEventSave } from "../../composables/useEventSave";
import type { SubmitDone } from "../../composables/useEntitySubmit";
import { useAppointments, appointmentResponseState, forbiddenMessageKey, type Appointment } from "../../composables/useAppointments";
import { useNotifications } from "../../composables/useNotifications";
import NextVisitTile from "./NextVisitTile.vue";
import PatientVisitRequests from "./PatientVisitRequests.vue";
import PatientAppInvite from "./PatientAppInvite.vue";
import NextVisitEmptyTile from "./NextVisitEmptyTile.vue";
import type { EventFormInitialData, EventSubmitPayload } from "../EventForm.vue";
import { useVisiblePolling } from "../../composables/useVisiblePolling";
import { useAuthStore } from "../../stores/auth";
import EntityLink from "../EntityLink.vue";
import CalendarDayList from "../calendar/CalendarDayList.vue";
import { appointmentEntry, encounterEntry, toGridEvent } from "../calendar/calendarEntries";
import type { CalendarGridEvent } from "../calendar/calendarTypes";
import { capitalizeFirst, dateKey } from "../../utils/calendarLayout";
import { apiFetch } from "../../composables/useApi";
import { usePatientCareTeam, type CareTeamMember } from "../../composables/usePatientCareTeam";
import { useIdentity } from "../../composables/useIdentity";
import { formatDiagnosis } from "../../utils/diagnosis";
import { deviceOrderState } from "../../utils/treatmentPlanStatus";
import { patientStatusColor, patientStatusLabel } from "../../utils/patientStatus";
import { fromEncounter, type PlannerEvent } from "../../utils/encounterMapping";
import type { PatientDetailsTabPatient, PatientSummary } from "./patientSummary";

/**
 * The patient's Detalles tab (NEO-206, layout decided in NEO-205): a summary
 * strip (diagnosis, latest PSG, device order, next appointment) over grouped
 * label · value rows. The documents checklist is not here — it lives in the
 * side panel and on Documentos. The strip and the extra rows come from
 * GET /patient/:id/summary; until it answers (or if it fails) the base rows
 * still show. The PSG comes back only for admin/doctor/manager.
 */
interface Tile {
  key: "diagnosis" | "psg" | "treatment" | "appointment";
  label: string;
  value: string;
  sub?: string;
  ahi?: number;
  /** Clicking the tile opens this tab. */
  tab?: string;
  /** …or runs this (the next visit opens in its dialog, CORE-159). */
  open?: () => void;
}

const EventForm = defineAsyncComponent(() => import("../EventForm.vue"));
const AppointmentDialog = defineAsyncComponent(() => import("../AppointmentDialog.vue"));
const AppointmentDetailDialog = defineAsyncComponent(() => import("../AppointmentDetailDialog.vue"));

const props = defineProps<{
  patient: PatientDetailsTabPatient;
  /** Diagnosis is health data — same roles as Documentos/Estudios (NEO-83). */
  canSeeStudies: boolean;
  /** Details is the open tab — tabs stay mounted (NEO-153), so coming back to it reloads. */
  active?: boolean;
}>();
const emit = defineEmits<{ "open-tab": [tab: string]; "open-study": [itemKey: string, category: ChecklistCategory]; book: [] }>();

const { t, locale } = useI18n();
const { specialtySet } = useIdentity();
const router = useRouter();
const authStore = useAuthStore();

/** HCP names link only for roles the HCP record is open to (a doctor has none) — read from the route itself. */
const canOpenHcp = computed(() => {
  const roles = router.resolve({ name: "hcp-detail", params: { id: "_" } }).meta.roles as string[] | undefined;
  return !roles || roles.includes(authStore.user?.role ?? "");
});

const isDoctor = computed(() => authStore.user?.role === "doctor");

type PatientAppointment = Appointment;
type EncounterRow = Parameters<typeof fromEncounter>[0];

// CORE-181 (ADR-029): each part of the card is a query under ["patient", id]; a write
// anywhere invalidates that prefix (useInvalidatePatient), so they refetch together.
const patientId = () => props.patient.id;
const summaryQuery = usePatientPartQuery<PatientSummary>(patientKeys.summary, (id) => `/api/v1/patient/${id}/summary`, patientId);
/** Every appointment of the patient, not only the next one (CORE-133). */
const appointmentsQuery = usePatientPartQuery<{ items?: PatientAppointment[] }>(patientKeys.appointments, (id) => `/api/v1/appointments?patient_id=${id}`, patientId);
/** Events (encounters) made for the patient (CORE-137). */
const eventsQuery = usePatientPartQuery<{ items?: EncounterRow[] }>(patientKeys.events, (id) => `/api/v1/encounter?patient_id=${id}`, patientId);
const summary = computed<PatientSummary | null>(() => summaryQuery.data.value ?? null);
const appointmentItems = computed<PatientAppointment[]>(() => appointmentsQuery.data.value?.items ?? []);
const eventItems = computed<PlannerEvent[]>(() => (eventsQuery.data.value?.items ?? []).map(fromEncounter));
watch(() => summaryQuery.error.value, (err) => err && reportCaught(err, { where: "PatientDetailsTab.summary", level: "warn" }));
const invalidatePatient = useInvalidatePatient();

const careTeam = usePatientCareTeam(toRef(() => props.patient.id));
/** The primary doctor has their own row in "care"; this group lists everyone else. */
const teamMembers = computed(() => careTeam.members.value.filter((m) => !m.primary));
/** "Via a visit · Since 4 Oct 2026 · Ana" — how, since when and by whom the HCP got access (D1). */
function accessLine(member: CareTeamMember): string {
  const how = t(`app.patients.detail.careTeam.source.${member.source ?? "manual"}`);
  if (!member.added_at) return how;
  const since = member.added_by_name
    ? t("app.patients.detail.careTeam.sinceBy", { date: formatDate(member.added_at), name: member.added_by_name })
    : t("app.patients.detail.careTeam.since", { date: formatDate(member.added_at) });
  return `${how} · ${since}`;
}
const removing = ref<CareTeamMember | null>(null);
/** The name in the confirm text; kept after it closes so the text doesn't blank while it fades (CORE-195). */
const removingName = ref("");
watch(removing, (member) => {
  if (member) removingName.value = member.name;
});
const adding = ref(false);
const addPractitionerId = ref<string | null>(null);
const allPractitioners = ref<{ id: string; name: string }[]>([]);
const loadingOptions = ref(false);
const addOptions = computed(() => {
  const taken = new Set(careTeam.members.value.map((m) => m.practitioner_id));
  if (props.patient.practitioner_id) taken.add(props.patient.practitioner_id);
  return allPractitioners.value.filter((p) => !taken.has(p.id));
});

async function openAdd(): Promise<void> {
  adding.value = true;
  addPractitionerId.value = null;
  if (allPractitioners.value.length) return;
  loadingOptions.value = true;
  try {
    const res = await apiFetch("/api/v1/practitioner?limit=-1", { handleErrors: false });
    if (res.ok) allPractitioners.value = ((await res.json()) as { items?: { id: string; name: string }[] }).items ?? [];
  } catch (err) {
    reportCaught(err, { where: "PatientDetailsTab.practitioners" });
  } finally {
    loadingOptions.value = false;
  }
}

async function onAdd(): Promise<void> {
  if (!addPractitionerId.value) return;
  if (await careTeam.add(addPractitionerId.value)) {
    adding.value = false;
    addPractitionerId.value = null;
  }
}

async function onRemove(): Promise<void> {
  if (!removing.value) return;
  if (await careTeam.remove(removing.value.practitioner_id)) removing.value = null;
}

/** Both visit lists answered once: only then can "nothing booked" be told apart from "still loading". */
const visitsLoaded = computed(() => appointmentsQuery.data.value !== undefined && eventsQuery.data.value !== undefined);

/** Refetch every part of the card; each keeps its old data on screen until the new one arrives. */
async function refresh(): Promise<void> {
  await Promise.all([invalidatePatient(props.patient.id), careTeam.load()]);
}

/** Fingerprint of the card (GET /patient/:id/version) — compared to know when someone else changed it. */
let version: string | null = null;
async function fetchVersion(): Promise<string | null> {
  const res = await apiFetch(`/api/v1/patient/${props.patient.id}/version`, { handleErrors: false });
  return res.ok ? ((await res.json()) as { version: string }).version : null;
}
async function refreshIfChanged(): Promise<void> {
  try {
    const next = await fetchVersion();
    if (!next || next === version) return;
    version = next;
    await refresh();
  } catch (err) {
    reportCaught(err, { where: "PatientDetailsTab.refreshIfChanged", level: "warn" });
  }
}

onMounted(async () => {
  void careTeam.load();
  // benign: without a baseline the first poll only records the fingerprint.
  version = await fetchVersion().catch(() => null);
});
// A booking can add a doctor to the care team (CORE-132): reload it whenever the visits change.
watch(() => appointmentsQuery.data.value, (_now, before) => {
  if (before !== undefined) void careTeam.load();
});
// A study or document saved (NEO-173): the summary's tiles change.
onPatientChecklistUpdated(() => props.patient.id, () => void invalidatePatient(props.patient.id));
watch(() => props.active, (active, was) => {
  if (active && was === false) void refresh();
});
// Someone else changed the patient: checked every minute while visible and on return to the app.
useVisiblePolling(() => (props.active === false ? null : 60_000), refreshIfChanged);
watch(
  () => props.patient.id,
  () => {
    careTeam.members.value = [];
    adding.value = false;
    version = null;
    void careTeam.load();
  },
);

/** Upcoming soonest first, then past most recent first. */
const appointments = computed(() => {
  const now = Date.now();
  const at = (a: PatientAppointment) => new Date(a.start_at).getTime();
  const upcoming = appointmentItems.value.filter((a) => at(a) >= now).sort((a, b) => at(a) - at(b));
  const past = appointmentItems.value.filter((a) => at(a) < now).sort((a, b) => at(b) - at(a));
  return [...upcoming, ...past];
});

/** Upcoming soonest first, then past most recent first (same order as appointments). */
const events = computed(() => {
  const now = Date.now();
  const at = (e: PlannerEvent) => new Date(e.start_at).getTime();
  const upcoming = eventItems.value.filter((e) => at(e) >= now).sort((a, b) => at(a) - at(b));
  const past = eventItems.value.filter((e) => at(e) < now).sort((a, b) => at(b) - at(a));
  return [...upcoming, ...past];
});

/**
 * Citas (NEO-256): appointments and events as calendar rows, one day list per
 * day — upcoming days soonest first, then past days most recent first.
 */
/** The visit whose outcome is being saved: its buttons wait. */
const resolving = ref<string | null>(null);
const visitDays = computed(() => {
  const now = Date.now();
  const rows = [
    ...appointmentItems.value.map((a) => appointmentEntry(a)),
    ...eventItems.value.map((e) => encounterEntry(e, t("user.planner.form.fieldTitle"))),
  ]
    .map((e) => ({ at: new Date(e.start_at).getTime(), row: visitRow(toGridEvent(e, now), e.kind === "appointment") }))
    .sort((x, y) => x.at - y.at);
  const byDay = new Map<string, CalendarGridEvent[]>();
  for (const { row } of rows) byDay.set(row.dayKey, [...(byDay.get(row.dayKey) ?? []), row]);
  return [...byDay.entries()].map(([key, events]) => ({ key, events }));
});
/** CORE-572: what is coming and what is behind are two lists; a past day always says its year. */
const visitGroups = computed(() => {
  const todayKey = dateKey(new Date());
  // By whether the visit is over, not by date: a morning visit is behind by the afternoon.
  const split = (isPast: boolean) => visitDays.value.map((d) => ({ key: d.key, events: d.events.filter((e) => !!e.past === isPast) })).filter((d) => d.events.length);
  const upcoming = split(false).map((d) => ({ ...d, label: dayLabel(d.key, false) }));
  const past = split(true).sort((a, b) => b.key.localeCompare(a.key)).map((d) => ({ ...d, label: dayLabel(d.key, d.key !== todayKey) }));
  return [
    { key: "upcoming", title: upcoming.length && past.length ? t("app.patients.detail.visits.upcoming") : "", days: upcoming },
    { key: "past", title: past.length ? t("app.patients.detail.visits.past") : "", days: past },
  ].filter((g) => g.days.length);
});
function visitRow(row: CalendarGridEvent, isAppointment: boolean): CalendarGridEvent {
  // Only an appointment has an outcome to record; a past event keeps its own status word.
  const awaiting = isAppointment && !!row.past && row.status === "scheduled";
  return {
    ...row,
    statusLabel: awaiting ? t("app.patients.detail.visits.awaitingOutcome") : t(`user.appointments.status.${row.status}`),
    resolvable: awaiting && canRecordOutcome.value,
    resolving: resolving.value === row.id,
    // "Awaiting a reply" stops meaning anything once the visit is over.
    responseIcon: row.past ? undefined : row.responseIcon,
  };
}
async function resolveVisit(id: string, status: "completed" | "no_show"): Promise<void> {
  if (resolving.value) return;
  resolving.value = id;
  try {
    const result = await updateAppointment(id, { status });
    if (!result.ok || !result.appointment) {
      notifications.show(t(result.forbidden ? forbiddenMessageKey(result.forbiddenReason) : "user.appointments.form.errorSave"), "error");
      return;
    }
    onAppointmentChanged(result.appointment);
  } catch (err) {
    reportCaught(err, { where: "PatientDetailsTab.resolveVisit" });
    notifications.show(t("user.appointments.form.errorSave"), "error");
  } finally {
    resolving.value = null;
  }
}
/** The calendar's day title ("Tuesday, 6 October"), plus the year when it is not this year. */
function dayLabel(key: string, withYear: boolean): string {
  const [y, m, d] = key.split("-").map(Number);
  const sameYear = !withYear && y === new Date().getFullYear();
  const format = new Intl.DateTimeFormat(intlLocale(locale.value), { weekday: "long", day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) });
  return capitalizeFirst(format.format(new Date(y, m - 1, d, 12)));
}
function openVisit(id: string): void {
  const event = eventItems.value.find((e) => e.id === id);
  if (event) openEvent(event);
  else void openAppointment(id);
}

/**
 * The soonest upcoming scheduled visit, appointment or event (CORE-159). The
 * summary's next appointment is only the fallback until the lists load.
 */
type NextVisit =
  | { kind: "appointment"; id: string; start_at: string; appointment?: Appointment }
  | { kind: "event"; id: string; start_at: string; event: PlannerEvent };
const nextVisit = computed<NextVisit | null>(() => {
  const now = Date.now();
  const upcoming = (iso: string) => new Date(iso).getTime() >= now;
  const candidates: NextVisit[] = [
    ...appointments.value
      .filter((a) => a.status === "scheduled" && upcoming(a.start_at))
      .map((a) => ({ kind: "appointment" as const, id: a.id, start_at: a.start_at, appointment: a })),
    ...events.value
      .filter((e) => e.status === "scheduled" && upcoming(e.start_at))
      .map((e) => ({ kind: "event" as const, id: e.id, start_at: e.start_at, event: e })),
  ];
  const fallback = summary.value?.next_appointment;
  if (!appointmentItems.value.length && fallback) candidates.push({ kind: "appointment", id: fallback.id, start_at: fallback.start_at });
  candidates.sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());
  return candidates[0] ?? null;
});

// ── visit dialogs (CORE-159): the same ones the calendar opens ──────────────

const showAppointment = ref(false);
const selectedAppointment = ref<Appointment | null>(null);
const showBooking = ref(false);
const bookingAppointment = ref<Appointment | null>(null);
const bookingPatient = ref<{ id: string; name: string; practitioner_id?: string | null } | null>(null);
const bookingPractitioner = ref<{ id: string; name: string } | null>(null);
const bookingStart = ref<string | null>(null);
const showEventForm = ref(false);
const eventFormInitial = ref<EventFormInitialData | undefined>(undefined);

/** From the list when it is there; otherwise (summary fallback) fetched by id. */
async function openAppointment(id: string): Promise<void> {
  let appointment = appointmentItems.value.find((a) => a.id === id) ?? null;
  if (!appointment) {
    try {
      const res = await apiFetch(`/api/v1/appointments/${encodeURIComponent(id)}`, { handleErrors: false });
      if (!res.ok) return;
      appointment = (await res.json()) as Appointment;
    } catch (err) {
      reportCaught(err, { where: "PatientDetailsTab.openAppointment" });
      return;
    }
  }
  selectedAppointment.value = appointment;
  showAppointment.value = true;
}

/** Every query of this patient refetches: this tab, the next-visit tile, the side panel. */
function onVisitSaved(): void {
  void invalidatePatient(props.patient.id);
}
function onAppointmentChanged(appointment: Appointment): void {
  selectedAppointment.value = appointment;
  onVisitSaved();
}
function onReschedule(appointment: Appointment): void {
  showAppointment.value = false;
  bookingAppointment.value = appointment;
  bookingPatient.value = null;
  bookingPractitioner.value = null;
  bookingStart.value = null;
  showBooking.value = true;
}
/** Same as the calendar: the next visit a week later, same patient and doctor. */
function onBookNext(appointment: Appointment): void {
  showAppointment.value = false;
  bookingAppointment.value = null;
  bookingPatient.value = { id: appointment.patient_id, name: appointment.patient_name ?? "", practitioner_id: appointment.practitioner_id };
  bookingPractitioner.value = { id: appointment.practitioner_id, name: appointment.practitioner_name ?? "" };
  bookingStart.value = new Date(new Date(appointment.start_at).getTime() + 7 * 86_400_000).toISOString();
  showBooking.value = true;
}

function openEvent(e: PlannerEvent): void {
  eventFormInitial.value = {
    id: e.id,
    title: e.title,
    start_at: e.start_at,
    end_at: e.end_at,
    type: e.type,
    status: e.status,
    attendees: e.attendees,
    location: e.location,
    video_link: e.video_link,
    notes: e.notes,
    region: e.region,
    patient_ids: e.patient_ids,
  };
  showEventForm.value = true;
}
const saveEvent = useEventSave("PatientDetailsTab.onEventFormSubmit");
function onEventFormSubmit(payload: EventSubmitPayload, done: SubmitDone): Promise<void> {
  return saveEvent(payload, done, onVisitSaved);
}

// ── the next-visit tile (CORE-162): what it shows and its two quick actions ──

const appointmentRights = useAppointments();
const { canClose, update: updateAppointment } = appointmentRights;
const notifications = useNotifications();
// Past visits only: a rep records their outcome too (D1), but cannot complete an upcoming one.
const canRecordOutcome = computed(() => canClose.value || authStore.user?.role === "rep");
const RESPONSE_COLOR = { confirmed: "success", awaiting: "warning", cannot_attend: "error" } as const;

const nextVisitView = computed(() => {
  const next = nextVisit.value;
  if (!next) return null;
  if (next.kind === "event") {
    const type = t(next.event.type === "video" ? "user.planner.form.typeVideo" : "user.planner.form.typeF2f");
    return {
      startAt: next.start_at,
      timeZone: undefined,
      title: next.event.title || t("user.calendar.kind.encounter"),
      // The title already says what it is; the chip only says how (space: two tiles wide).
      chip: { text: type },
      canReschedule: true,
      canComplete: true,
    };
  }
  const a = next.appointment;
  const state = a ? appointmentResponseState(a) : null;
  return {
    startAt: next.start_at,
    timeZone: a?.timezone,
    title: a?.practitioner_name ? t("app.patients.detail.nextVisit.withDoctor", { name: a.practitioner_name }) : t("user.calendar.kind.appointment"),
    chip: state ? { text: t(`user.appointments.patientResponse.${state}`), color: RESPONSE_COLOR[state] } : null,
    // Until the list loads only the summary's id is known: open works, the actions wait for the full record.
    canReschedule: !!a && appointmentRights.canChange(a),
    canComplete: !!a && appointmentRights.canClose.value,
  };
});

function rescheduleNextVisit(): void {
  const next = nextVisit.value;
  if (next?.kind === "event") openEvent(next.event);
  else if (next?.appointment) onReschedule(next.appointment);
}

const confirmComplete = ref(false);
const completing = ref(false);
/** "Done" on the tile: the same status change as the visit dialog, without opening it. */
async function completeNextVisit(): Promise<void> {
  confirmComplete.value = false;
  const next = nextVisit.value;
  if (!next) return;
  completing.value = true;
  try {
    if (next.kind === "appointment") {
      const result = await appointmentRights.update(next.id, { status: "completed" });
      if (!result.ok) throw new Error("appointment update failed");
      notifications.show(t("user.appointments.detail.saved.completed"), "success", undefined, { icon: "nav-appointments" });
    } else {
      const res = await apiFetch(`/api/v1/encounter/${encodeURIComponent(next.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "completed" }),
        handleErrors: false,
      });
      if (!res.ok) throw new Error(`encounter update ${res.status}`);
      notifications.show(t("app.patients.detail.nextVisit.eventCompleted"), "success", undefined, { icon: "nav-planner" });
    }
    onVisitSaved();
  } catch (err) {
    reportCaught(err, { where: "PatientDetailsTab.completeNextVisit" });
    notifications.show(t("user.appointments.form.errorSave"), "error");
  } finally {
    completing.value = false;
  }
}

const numberFormat = computed(() => new Intl.NumberFormat(intlLocale(locale.value), { maximumFractionDigits: 1 }));
const fmt = (n: number) => numberFormat.value.format(n);

/** A plain YYYY-MM-DD is a calendar day: read it as local noon so no time zone moves it to the day before. */
function formatDate(value: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return date.toLocaleDateString(intlLocale(locale.value), opts);
}

const regionBreadcrumb = computed(() => {
  const path = props.patient.territory_path;
  if (path && path.length > 0) return path.map((node) => (node.code || node.name).toLowerCase()).join("/");
  return props.patient.region || "—";
});

const shippingAddress = computed(() => {
  const address = summary.value?.shipping_address;
  if (!address) return null;
  const parts = [address.line1, address.city, address.postal_code].filter((part): part is string => typeof part === "string" && part.trim() !== "");
  return parts.length ? parts.join(", ") : null;
});

const consentWithdrawnAt = computed(() => summary.value?.data_consent_withdrawn_at ?? null);

const tiles = computed<Tile[]>(() => {
  const out: Tile[] = [];
  const study = summary.value?.latest_study ?? null;

  const diagnosis = props.canSeeStudies ? formatDiagnosis(props.patient.diagnosis_code ?? study?.diagnosis_code ?? null) : null;
  if (diagnosis) out.push({ key: "diagnosis", label: t("app.patients.detail.summary.diagnosis"), value: diagnosis });

  if (study?.ahi_score != null) {
    const sub = [
      study.spo2_nadir != null ? `SpO₂ ${fmt(study.spo2_nadir)} %` : null,
      study.odi != null ? `ODI ${fmt(study.odi)}` : null,
    ].filter(Boolean).join(" · ");
    out.push({
      key: "psg",
      label: study.study_date
        ? t("app.patients.detail.summary.psg", { date: formatDate(study.study_date, { day: "numeric", month: "short" }) })
        : t("app.patients.detail.summary.psgNoDate"),
      value: t("app.patients.detail.summary.perHour", { n: fmt(study.ahi_score) }),
      ahi: study.ahi_score,
      sub: sub || undefined,
      tab: "studies",
    });
  } else if (props.canSeeStudies && props.patient.ahi_baseline != null) {
    // No scored study yet: the baseline IAH is the only number there is (NEO-247); health data, so gated like diagnosis.
    out.push({
      key: "ahiBaseline",
      label: t("app.patients.detail.ahiBaseline"),
      value: t("app.patients.detail.summary.perHour", { n: fmt(props.patient.ahi_baseline) }),
      ahi: props.patient.ahi_baseline,
    });
  }

  const order = summary.value?.device_order ?? null;
  if (order) {
    const state = deviceOrderState(order);
    if (state !== "cancelled") {
      out.push({
        key: "treatment",
        label: t("app.patients.detail.summary.treatment"),
        value: t("app.patients.detail.summary.oralAppliance"),
        sub: t(`app.deviceOrder.state.${state}`),
        tab: "orthoapnea",
      });
    }
  }

  // CORE-162: the next visit comes first, half the strip; with nothing booked its slot offers to book.
  const next = nextVisit.value;
  if (next) {
    const start = new Date(next.start_at);
    const timeZone = next.kind === "appointment" ? next.appointment?.timezone : undefined;
    out.unshift({
      key: "appointment",
      label: t("app.patients.detail.summary.nextAppointment"),
      value: start.toLocaleDateString(intlLocale(locale.value), { day: "numeric", month: "short", timeZone }),
      open: next.kind === "event" ? () => openEvent(next.event) : () => void openAppointment(next.id),
    });
  } else if (visitsLoaded.value) {
    out.unshift({ key: "appointment", label: t("app.patients.detail.summary.nextAppointment"), value: "" });
  }
  return out;
});
</script>

<style scoped>
.patient-details__visits-title {
  margin: 16px 0 4px;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  opacity: 0.7;
}

/* Container queries, not media queries: the tab column is 720px wide next to
   the side panel and full width on a tablet — the layout follows the column.
   One gutter for tiles and groups, so the tile grid lines up with the two
   group columns under it. */
.patient-details {
  container-type: inline-size;
  --pd-gutter: var(--space-4, 16px);
  display: flex;
  flex-direction: column;
  gap: var(--pd-gutter);
}

.patient-details__banner {
  display: flex;
  align-items: center;
  gap: var(--space-2, 8px);
  margin: 0;
  padding: var(--space-2, 8px) var(--space-3, 12px);
  border-radius: var(--pwa-radius, 12px);
  background: rgba(var(--v-theme-error), 0.1);
  color: rgb(var(--v-theme-error-ink));
  font-size: 0.875rem;
}
.patient-details__banner-icon {
  flex: none;
}

/* Two tiles per row on a phone, four from 560px of column. */
.patient-details__tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--pd-gutter);
}
/* Four columns that wrap: the next visit first at half the width, the rest after it (CORE-162). */
@container (min-width: 560px) {
  .patient-details__tiles {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.patient-details__tile {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: var(--space-3, 12px);
  border: none;
  border-radius: var(--pwa-radius, 12px);
  background: rgba(var(--v-theme-on-surface), 0.04);
  color: inherit;
  font: inherit;
  text-align: left;
}
.patient-details__tile--link {
  cursor: pointer;
  text-decoration: none;
  transition: background-color 150ms ease;
}
.patient-details__tile--link:hover {
  background: rgba(var(--v-theme-on-surface), 0.07);
}
/* Inset, like the tabs: never clipped by a parent. */
.patient-details__tile--link:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary));
}

.patient-details__tile-key {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.patient-details__tile-value {
  font-size: 1.0625rem;
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
  /* A long ICD-10 label stops at three lines; the full text is in the tooltip. */
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.patient-details__tile-scale {
  margin: var(--space-1, 4px) 0 2px;
}
.patient-details__tile-sub {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

/* One column on a phone, two from 640px of column; a group never splits. */
.patient-details__groups {
  columns: 1;
  column-gap: var(--pd-gutter);
}
@container (min-width: 640px) {
  .patient-details__groups {
    columns: 2;
  }
}

.patient-details__group {
  break-inside: avoid;
  margin-bottom: var(--pd-gutter);
}
.patient-details__group-title {
  margin: 0 0 var(--space-1, 4px) 2px;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.patient-details__rows {
  margin: 0;
  border-radius: var(--pwa-radius, 12px);
  background: rgba(var(--v-theme-on-surface), 0.04);
}
.patient-details__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3, 12px);
  min-height: 40px;
  padding: var(--space-2, 8px) var(--space-3, 12px);
  font-size: 0.875rem;
}
.patient-details__row + .patient-details__row {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.patient-details__row dt {
  flex: none;
  max-width: 50%;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.patient-details__row dd {
  min-width: 0;
  margin: 0;
  text-align: right;
  overflow-wrap: anywhere;
}
/* The doctor's avatar + name + specialty: keep it a right-aligned block. */
.patient-details__row--entity dd {
  display: flex;
  justify-content: flex-end;
}

/* Care team (CORE-132): the doctor (+ remove) on top, full width; how and since when underneath. */
.patient-details__row--member {
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-1, 4px);
}
.patient-details__row--member dd {
  order: -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-1, 4px);
  text-align: left;
}
.patient-details__row--member dt {
  max-width: none;
  font-size: 0.75rem;
}
.patient-details__row--add {
  justify-content: flex-end;
}
.patient-details__add-field {
  flex: 1;
  min-width: 0;
}

.patient-details__link {
  color: rgb(var(--v-theme-primary));
  text-decoration: none;
}

/* NEO-256: the calendar's day list reads these tokens from its host (CalendarView defines the same). */
.patient-details__visits {
  --cal-line-strong: rgba(var(--v-theme-on-surface), 0.14);
  --cal-muted: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  --cal-hover: rgba(var(--v-theme-on-surface), 0.08);
  display: grid;
  gap: 12px;
}
</style>
