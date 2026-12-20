<template>
  <div class="patient-visit" data-testid="patient-visit">
    <h1>{{ t("patientVisit.title") }}</h1>
    <AppLoadingState v-if="loading" />
    <template v-else>
      <section v-if="pending" class="patient-visit__card" data-testid="patient-request-pending">
        <h2>{{ t("patientVisit.pendingTitle") }}</h2>
        <p>{{ t("patientVisit.pendingBody") }}</p>
        <ul class="patient-visit__slots">
          <li v-for="slot in pending.preferred_slots" :key="slot">{{ formatWhen(slot) }}</li>
        </ul>
        <AppButton variant="outlined" class="text-none" :loading="busy" data-testid="patient-request-cancel" @click="cancel">
          {{ t("patientVisit.cancelRequest") }}
        </AppButton>
      </section>

      <section v-if="declined" class="patient-visit__card" role="status" data-testid="patient-request-declined">
        <h2>{{ t("patientVisit.declinedTitle") }}</h2>
        <p>{{ t("patientVisit.declinedBody") }}</p>
      </section>

      <form v-if="!pending" class="patient-visit__card" novalidate data-testid="patient-request-form" @submit.prevent="send">
        <h2>{{ t("patientVisit.askTitle") }}</h2>
        <p>{{ t("patientVisit.askBody") }}</p>
        <VTextField
          v-for="(_, i) in slots"
          :key="i"
          v-model="slots[i]"
          type="datetime-local"
          density="comfortable"
          :label="t('patientVisit.slotLabel', { n: i + 1 })"
          :data-testid="`patient-slot-${i}`"
        />
        <AppButton v-if="slots.length < 3" variant="text" class="text-none" data-testid="patient-add-slot" @click="slots.push('')">
          {{ t("patientVisit.addSlot") }}
        </AppButton>
        <VTextField v-model="note" density="comfortable" :label="t('patientVisit.note')" maxlength="500" data-testid="patient-request-note" />
        <p v-if="failed" class="patient-visit__error" role="alert">{{ t("patientVisit.error") }}</p>
        <AppButton color="primary" size="large" block class="text-none" type="submit" :loading="busy" :disabled="chosen.length === 0" data-testid="patient-request-send">
          {{ t("patientVisit.send") }}
        </AppButton>
      </form>

      <section class="patient-visit__list" :aria-label="t('patientVisit.yourVisits')">
        <h2>{{ t("patientVisit.yourVisits") }}</h2>
        <p v-if="appointments.length === 0" data-testid="patient-no-visits">{{ t("patientVisit.none") }}</p>
        <ul v-else>
          <li v-for="a in appointments" :key="a.id" class="patient-visit__item" data-testid="patient-visit-item">
            <strong>{{ formatWhen(a.start_at, a.timezone) }}</strong>
            <span>{{ [a.doctor_name, a.clinic_name].filter(Boolean).join(" · ") }}</span>
            <span class="patient-visit__status">{{ t(`patientVisit.status.${a.status}`) }}</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../components/AppButton.vue";
import AppLoadingState from "../components/AppLoadingState.vue";
import {
  cancelRequest,
  dateLocale,
  fetchAppointments,
  fetchRequests,
  sendRequest,
  type AppointmentRequest,
  type PatientAppointment,
} from "../patient/api";

/** Tu cita: the patient's visits and a request with up to 3 preferred times the clinic confirms (NEO-336). */
const { t, locale } = useI18n();

const loading = ref(true);
const busy = ref(false);
const failed = ref(false);
const appointments = ref<PatientAppointment[]>([]);
const requests = ref<AppointmentRequest[]>([]);
const slots = ref<string[]>([""]);
const note = ref("");

const pending = computed(() => requests.value.find((r) => r.status === "pending"));
/** The newest request was declined and nothing is pending: tell the patient to ask again. */
const declined = computed(() => !pending.value && requests.value[0]?.status === "declined");
const chosen = computed(() =>
  slots.value
    .filter((s) => s !== "")
    .map((s) => new Date(s))
    .filter((d) => !Number.isNaN(d.getTime()))
    .map((d) => d.toISOString()),
);

function formatWhen(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(dateLocale(locale.value), { dateStyle: "full", timeStyle: "short", ...(timeZone ? { timeZone } : {}) }).format(new Date(iso));
}

async function load(): Promise<void> {
  try {
    [appointments.value, requests.value] = await Promise.all([fetchAppointments(), fetchRequests()]);
  } catch (err) {
    reportCaught(err, { where: "patient.visit.load", level: "warn" });
  } finally {
    loading.value = false;
  }
}

async function send(): Promise<void> {
  busy.value = true;
  failed.value = false;
  try {
    await sendRequest(chosen.value, note.value);
    slots.value = [""];
    note.value = "";
    requests.value = await fetchRequests();
  } catch (err) {
    failed.value = true;
    reportCaught(err, { where: "patient.visit.send", level: "warn" });
  } finally {
    busy.value = false;
  }
}

async function cancel(): Promise<void> {
  if (!pending.value) return;
  busy.value = true;
  try {
    await cancelRequest(pending.value.id);
    requests.value = await fetchRequests();
  } catch (err) {
    reportCaught(err, { where: "patient.visit.cancel", level: "warn" });
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.patient-visit {
  padding: var(--space-6, 24px) var(--space-4, 16px);
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
  max-width: 560px;
  margin: 0 auto;
}

.patient-visit h1 {
  font-size: 1.75rem;
  margin: 0;
}

.patient-visit h2 {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}

.patient-visit p {
  margin: 0;
}

.patient-visit__card,
.patient-visit__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 12px);
  padding: var(--space-5, 20px);
  border-radius: 24px;
  background: rgba(var(--v-theme-surface), 0.9);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}

.patient-visit__slots,
.patient-visit__list ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-2, 8px);
}

.patient-visit__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.patient-visit__status {
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.patient-visit__error {
  color: rgb(var(--v-theme-error-ink));
}
</style>
