<template>
  <div class="patient-progress" data-testid="patient-progress">
    <h1>{{ t("patientProgress.title") }}</h1>
    <p class="patient-progress__intro">{{ t("patientProgress.intro") }}</p>
    <AppLoadingState v-if="loading" />
    <p v-else-if="failed" role="alert" data-testid="patient-progress-error">{{ t("patientProgress.error") }}</p>
    <template v-else>
      <section class="patient-progress__card" data-testid="patient-progress-trend">
        <p v-if="trend.recent === null">{{ t("patientProgress.none") }}</p>
        <template v-else>
          <strong>{{ t("patientProgress.recent", { pct: trend.recent }) }}</strong>
          <span v-if="trend.previous !== null">{{ t("patientProgress.previous", { pct: trend.previous }) }}</span>
          <span v-else>{{ t("patientProgress.noPrevious") }}</span>
        </template>
      </section>

      <form class="patient-progress__card" novalidate data-testid="patient-night-form" @submit.prevent="save">
        <h2>{{ t("patientProgress.formTitle") }}</h2>
        <VTextField v-model="date" type="date" density="comfortable" :label="t('patientProgress.date')" data-testid="patient-night-date" />
        <VTextField v-model.number="calm" type="number" min="0" max="100" density="comfortable" :label="t('patientProgress.calm')" data-testid="patient-night-calm" />
        <VTextField v-model.number="hours" type="number" min="0" max="16" step="0.5" density="comfortable" :label="t('patientProgress.hours')" data-testid="patient-night-hours" />
        <VSelect v-model="sleepiness" :items="[1, 2, 3, 4, 5]" density="comfortable" :label="t('patientProgress.sleepiness')" data-testid="patient-night-sleepiness" />
        <VCheckbox v-model="worn" density="comfortable" hide-details :label="t('patientProgress.worn')" data-testid="patient-night-worn" />
        <VCheckbox v-model="jaw" density="comfortable" hide-details :label="t('patientProgress.jaw')" data-testid="patient-night-jaw" />
        <p v-if="saveFailed" role="alert" data-testid="patient-night-save-error">{{ t("patientProgress.saveError") }}</p>
        <p v-if="justSaved" role="status" data-testid="patient-night-saved">{{ t("patientProgress.saved") }}</p>
        <AppButton color="primary" size="large" block class="text-none" type="submit" :loading="saving" data-testid="patient-night-save">
          {{ t("patientProgress.save") }}
        </AppButton>
      </form>

      <section v-if="nights.length > 0" class="patient-progress__list" :aria-label="t('patientProgress.listTitle')">
        <h2>{{ t("patientProgress.listTitle") }}</h2>
        <ul>
          <li v-for="n in nights" :key="n.date" class="patient-progress__item" data-testid="patient-night-item">
            <strong>{{ formatDate(n.date) }}</strong>
            <span>{{ t("patientProgress.nightLine", { pct: n.calm_pct, hours: n.hours_slept }) }}</span>
            <span class="patient-progress__meta">
              {{ [t(n.device_worn ? "patientProgress.wornYes" : "patientProgress.wornNo"), t("patientProgress.sleepinessShort", { n: n.sleepiness }), n.jaw_pain ? t("patientProgress.jawYes") : null].filter(Boolean).join(" · ") }}
            </span>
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
import { dateLocale, fetchNights, saveNightEntry, type PatientNight } from "../patient/api";
import { calmTrend } from "../patient/nights";

/**
 * Progreso: the patient logs a night (% calm, hours, 3 morning answers) and sees whether nights are getting calmer (NEO-348).
 * Self-reported; never an apnea result.
 */
const { t, locale } = useI18n();

const loading = ref(true);
const failed = ref(false);
const saving = ref(false);
const saveFailed = ref(false);
const justSaved = ref(false);
const nights = ref<PatientNight[]>([]);

const today = (): string => new Date().toISOString().slice(0, 10);
const date = ref(today());
const calm = ref<number | null>(null);
const hours = ref<number | null>(null);
const sleepiness = ref(3);
const worn = ref(true);
const jaw = ref(false);

const trend = computed(() => calmTrend(nights.value));
const formatDate = (d: string): string => new Intl.DateTimeFormat(dateLocale(locale.value), { dateStyle: "medium" }).format(new Date(`${d}T12:00:00`));

async function load(): Promise<void> {
  nights.value = (await fetchNights()).items;
}

async function save(): Promise<void> {
  saving.value = true;
  saveFailed.value = false;
  justSaved.value = false;
  try {
    await saveNightEntry({
      date: date.value,
      calm_pct: Number(calm.value),
      hours_slept: Number(hours.value),
      device_worn: worn.value,
      sleepiness: sleepiness.value,
      jaw_pain: jaw.value,
    });
    await load();
    justSaved.value = true;
  } catch (err) {
    reportCaught(err);
    saveFailed.value = true;
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  try {
    await load();
  } catch (err) {
    reportCaught(err);
    failed.value = true;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.patient-progress {
  padding: var(--space-6, 24px) var(--space-4, 16px);
  padding-bottom: 112px;
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
  max-width: 560px;
  margin: 0 auto;
}
.patient-progress h1 {
  font-size: 1.75rem;
  margin: 0;
}
.patient-progress h2 {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}
.patient-progress p {
  margin: 0;
}
.patient-progress__intro {
  color: rgba(var(--v-theme-on-surface), 0.72);
}
.patient-progress__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 12px);
  padding: var(--space-5, 20px);
  border-radius: 24px;
  background: rgba(var(--v-theme-surface), 0.9);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.patient-progress__list ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 12px);
}
.patient-progress__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-4, 16px) var(--space-5, 20px);
  border-radius: 24px;
  background: rgba(var(--v-theme-surface), 0.9);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.patient-progress__meta {
  color: rgba(var(--v-theme-on-surface), 0.72);
  font-size: 0.8125rem;
}
</style>
