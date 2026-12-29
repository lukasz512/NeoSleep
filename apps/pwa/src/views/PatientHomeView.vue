<template>
  <div class="patient-home" data-testid="patient-home">
    <AppLoadingState v-if="loading" />
    <template v-else>
      <h1 class="patient-home__greeting pk-card--enter" data-testid="patient-greeting">
        {{ greeting }}
      </h1>

      <section class="patient-home__gauge pk-card pk-card--enter" :style="{ '--o': 1 }" :aria-label="t('patientHome.calmLabel')" data-testid="patient-calm-gauge">
        <div class="patient-home__ring" role="img" :aria-label="`${calmValue}% ${t('patientHome.calmLabel')}`" data-testid="patient-calm-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--pk-soft)" stroke-width="8" />
            <circle class="patient-home__arc" cx="60" cy="60" r="50" fill="none" stroke="var(--pk-pri)" stroke-width="8" stroke-linecap="round" stroke-dasharray="314" :stroke-dashoffset="314 - (314 * calmShown) / 100" transform="rotate(-90 60 60)" />
          </svg>
          <div class="patient-home__ring-text">
            <span class="patient-home__pct" data-testid="patient-calm-pct">{{ calmShown }}<small>%</small></span>
            <span class="patient-home__ring-label">{{ t("patientHome.calmLabel") }}</span>
          </div>
        </div>
        <PatientDemoChip v-if="!latestNight" data-testid="patient-calm-demo" />
        <p class="patient-home__before" data-testid="patient-before">
          {{ t("patientHome.beforeDevice", { pct: BEFORE_SAMPLE }) }}
          <PatientDemoChip />
        </p>
      </section>

      <section class="pk-card pk-card--enter patient-home__minis" :style="{ '--o': 2 }" :aria-label="t('patientHome.gaugesTitle')" data-testid="patient-gauges">
        <component :is="g.to ? 'RouterLink' : 'div'" v-for="g in gauges" :key="g.key" :to="g.to" class="patient-home__mini" :data-testid="`patient-gauge-${g.key}`">
          <span class="patient-home__mini-ring">
            <svg viewBox="0 0 120 120" width="64" height="64" aria-hidden="true">
              <circle cx="60" cy="60" r="50" fill="none" stroke="var(--pk-soft)" stroke-width="9" />
              <circle cx="60" cy="60" r="50" fill="none" :stroke="g.color" stroke-width="9" stroke-linecap="round" stroke-dasharray="314" :stroke-dashoffset="314 - 314 * g.fill * gaugeProgress" transform="rotate(-90 60 60)" />
            </svg>
            <span class="patient-home__mini-val" :data-testid="`patient-gauge-${g.key}-val`">{{ g.text }}</span>
          </span>
          <span class="patient-home__mini-label">{{ t(`patientHome.gauge.${g.key}`) }}</span>
        </component>
        <PatientDemoChip class="patient-home__minis-chip" />
      </section>

      <section class="pk-card pk-card--enter patient-home__card" :style="{ '--o': 2 }" :aria-label="t('patientHome.moodTitle')" data-testid="patient-mood">
        <h2>{{ t("patientHome.moodTitle") }} <PatientDemoChip /></h2>
        <div class="patient-home__moods">
          <button v-for="m in MOODS" :key="m" type="button" class="patient-home__mood" :class="{ 'patient-home__mood--on': mood === m }" :aria-pressed="mood === m" :data-testid="`patient-mood-${m}`" @click="mood = mood === m ? null : m">
            {{ t(`patientHome.mood.${m}`) }}
          </button>
        </div>
        <RouterLink v-if="mood" to="/p/pregunta" class="pk-cta patient-home__more-q" data-testid="patient-mood-more">{{ t("patientHome.moreQuestions") }} ›</RouterLink>
      </section>

      <RouterLink to="/p/noche" class="patient-home__link" data-testid="patient-link-noche">
        <section class="pk-card pk-card--enter patient-home__card" :style="{ '--o': 3 }" data-testid="patient-night-strip">
          <div class="patient-home__row">
            <h2>{{ t("patientHome.yourNight") }} <PatientDemoChip /></h2>
            <span class="patient-home__more">{{ t("patientHome.record") }} ›</span>
          </div>
          <div class="patient-home__bars" aria-hidden="true">
            <span v-for="(h, i) in STRIP" :key="i" class="patient-home__bar" :style="{ height: `${h}%` }" />
          </div>
          <div class="patient-home__axis"><span>23:00</span><span>03:00</span><span>06:40</span></div>
        </section>
      </RouterLink>

      <section class="patient-home__card pk-card pk-card--enter" :style="{ '--o': 4 }" :aria-label="t('patientHome.nextVisit')" data-testid="patient-next-visit">
        <h2>{{ t("patientHome.nextVisit") }}</h2>
        <template v-if="next">
          <p class="patient-home__when">{{ formatWhen(next.start_at, next.timezone) }}</p>
          <p v-if="next.doctor_name || next.clinic_name" class="patient-home__where">
            {{ [next.doctor_name, next.clinic_name].filter(Boolean).join(" · ") }}
          </p>
        </template>
        <template v-else>
          <p>{{ t("patientHome.noVisit") }}</p>
          <AppButton color="primary" size="large" block class="text-none" data-testid="patient-ask-visit" @click="router.push('/p/cita')">
            {{ t("patientHome.askVisit") }}
          </AppButton>
        </template>
      </section>

      <RouterLink to="/p/mas" class="patient-home__link" data-testid="patient-forms-card">
        <section class="pk-card pk-card--enter patient-home__card patient-home__forms" :style="{ '--o': 5 }">
          <div class="patient-home__forms-ring" aria-hidden="true">{{ formsDone }}/{{ FORMS_TOTAL }}</div>
          <div>
            <h2>{{ t("patientHome.forms") }}</h2>
            <p>{{ t("patientHome.formsProgress", { done: formsDone, total: FORMS_TOTAL }) }}</p>
          </div>
        </section>
      </RouterLink>

      <RouterLink to="/p/camino" class="patient-home__link" data-testid="patient-stage-card">
        <section class="pk-card pk-card--enter patient-home__card" :style="{ '--o': 6 }">
          <div class="patient-home__row">
            <h2>{{ t("patientHome.path") }} <PatientDemoChip /></h2>
            <span class="patient-home__more">{{ t("patientHome.stageOf", { n: STAGE_NOW, total: STAGE_TOTAL }) }} ›</span>
          </div>
          <div class="patient-home__stagebar" aria-hidden="true">
            <span v-for="i in STAGE_TOTAL" :key="i" class="patient-home__stagedot" :class="{ 'patient-home__stagedot--on': i <= STAGE_NOW }" />
          </div>
        </section>
      </RouterLink>

      <div class="patient-home__links pk-card--enter" :style="{ '--o': 6 }">
        <RouterLink to="/p/pregunta" class="pk-card patient-home__tile" data-testid="patient-link-pregunta">{{ t("patientHome.askAssistant") }}</RouterLink>
        <RouterLink to="/p/camino" class="pk-card patient-home__tile" data-testid="patient-link-camino">{{ t("patientHome.path") }}</RouterLink>
        <RouterLink to="/p/dolor" class="pk-card patient-home__tile" data-testid="patient-link-dolor">{{ t("patientHome.jawPain") }}</RouterLink>
      </div>

      <AppButton variant="text" class="text-none" data-testid="patient-signout" @click="signOut">
        {{ t("patientHome.signOut") }}
      </AppButton>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useCountUp } from "../patient/useCountUp";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../components/AppButton.vue";
import AppLoadingState from "../components/AppLoadingState.vue";
import PatientDemoChip from "../components/PatientDemoChip.vue";
import { usePatientSession } from "../patient/session";
import { dateLocale, fetchAppointments, fetchMe, fetchNights, fetchTasks, type PatientAppointment, type PatientMe, type PatientNight, type PatientTask } from "../patient/api";

/** Inicio: greeting, calm gauge, mood, night strip, next visit, forms progress and links to the other screens (CORE-771). */
const { t, locale } = useI18n();
const router = useRouter();
const session = usePatientSession();

const FORMS_TOTAL = 5;
/** Sample values: the app has no data for these yet (marked with the demo chip). */
const BEFORE_SAMPLE = 48;
const CALM_SAMPLE = 57;
const STRIP = [22, 30, 46, 58, 40, 64, 72, 54, 38, 50, 68, 80, 62, 44, 36, 52, 70, 60, 42, 28];
const MOODS = ["good", "ok", "tired"] as const;
type Mood = (typeof MOODS)[number];

/** Sample values for the small gauges and the stage card: no API backs them yet (marked with the demo chip). */
const STAGE_NOW = 4;
const STAGE_TOTAL = 5;
const GAUGE_SAMPLE = [
  { key: "usage", text: "6/7", fill: 6 / 7, color: "#2F7FD8", to: undefined },
  { key: "jaw", text: "1", fill: 0.2, color: "#3F7F8C", to: "/p/dolor" },
  { key: "energy", text: "4/5", fill: 0.8, color: "#D08A1E", to: undefined },
] as const;

const loading = ref(true);
const me = ref<PatientMe | null>(null);
const appointments = ref<PatientAppointment[]>([]);
const tasks = ref<PatientTask[]>([]);
const nights = ref<PatientNight[]>([]);
const mood = ref<Mood | null>(null);

const next = computed(() => {
  const now = Date.now();
  return appointments.value
    .filter((a) => a.status === "scheduled" && Date.parse(a.start_at) >= now)
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))[0];
});

/** Nights come newest first. */
const latestNight = computed(() => nights.value[0] ?? null);
const calmValue = computed(() => latestNight.value?.calm_pct ?? CALM_SAMPLE);
const calmCount = useCountUp(() => calmValue.value);
const calmShown = calmCount.value;
const gaugeProgress = calmCount.progress;
const gauges = computed(() => [{ key: "calm", text: `${calmShown.value}`, fill: calmValue.value / 100, color: "var(--pk-pri)", to: "/p/noche" as string | undefined }, ...GAUGE_SAMPLE]);
const formsDone = computed(() => Math.max(0, FORMS_TOTAL - tasks.value.length));

const greeting = computed(() => {
  const name = me.value?.first_name;
  if (!name) return t("patientHome.greetingNoName");
  const hour = new Date().getHours();
  const part = hour >= 5 && hour < 12 ? "Morning" : hour >= 12 && hour < 20 ? "Afternoon" : "Evening";
  return t(`patientHome.greeting${part}`, { name });
});

function formatWhen(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(dateLocale(locale.value), { dateStyle: "full", timeStyle: "short", timeZone }).format(new Date(iso));
}

onMounted(async () => {
  try {
    [me.value, appointments.value] = await Promise.all([fetchMe(), fetchAppointments()]);
    const [t1, n1] = await Promise.allSettled([fetchTasks(), fetchNights()]);
    if (t1.status === "fulfilled") tasks.value = t1.value.items;
    if (n1.status === "fulfilled") nights.value = n1.value.items;
  } catch (err) {
    reportCaught(err, { where: "patient.home", level: "warn" });
  } finally {
    loading.value = false;
    calmCount.start();
  }
});

async function signOut(): Promise<void> {
  await session.signOut();
  await router.replace("/p/login");
}
</script>

<style scoped>
.patient-home {
  padding: var(--space-6, 24px) var(--space-4, 16px);
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
  max-width: 560px;
  margin: 0 auto;
}

.patient-home__greeting {
  font-size: 1.75rem;
  line-height: 1.25;
  margin: 0;
}

.patient-home__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2, 8px);
  padding: var(--space-5, 20px);
}

.patient-home__card h2 {
  font-size: 0.9375rem;
  font-weight: 600;
  margin: 0;
  color: var(--pk-sub);
  display: flex;
  align-items: center;
  gap: 8px;
}

.patient-home__card p {
  margin: 0;
}

.patient-home__when {
  font-size: 1.25rem;
  font-weight: 600;
}

.patient-home__gauge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2, 8px);
  padding: var(--space-6, 24px) var(--space-5, 20px);
}

.patient-home__ring {
  position: relative;
  width: 192px;
  height: 192px;
}

.patient-home__ring svg {
  width: 100%;
  height: 100%;
}

.patient-home__arc {
  transition: stroke-dashoffset 1.2s var(--pk-out, ease-out);
}

.patient-home__ring-text {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.patient-home__pct {
  font-size: 56px;
  font-weight: 200;
  letter-spacing: -2px;
  line-height: 1;
}

.patient-home__pct small {
  font-size: 22px;
}

.patient-home__ring-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--pk-sub);
}

.patient-home__before {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  flex-wrap: wrap;
  justify-content: center;
}

.patient-home__moods {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.patient-home__mood {
  min-height: 56px;
  border: 0;
  border-radius: 16px;
  background: var(--pk-soft);
  color: var(--pk-ink);
  font: 600 14px/1.2 inherit;
  cursor: pointer;
  transition: scale 0.5s var(--pk-spring, ease-out), background 0.2s;
}

.patient-home__mood:active {
  scale: 0.94;
}

.patient-home__mood--on {
  background: var(--pk-pri);
  color: var(--pk-onpri);
}

.patient-home__link {
  text-decoration: none;
  color: inherit;
  display: block;
}

.patient-home__row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.patient-home__more {
  font-size: 14px;
  color: var(--pk-pri);
  font-weight: 600;
}

.patient-home__bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 72px;
}

.patient-home__bar {
  flex: 1;
  border-radius: 3px;
  background: var(--pk-pri);
  opacity: 0.7;
}

.patient-home__axis {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--pk-sub);
}

.patient-home__forms {
  flex-direction: row;
  align-items: center;
  gap: var(--space-4, 16px);
}

.patient-home__forms-ring {
  width: 56px;
  height: 56px;
  border-radius: 28px;
  background: var(--pk-soft);
  color: var(--pk-pri);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
  flex: none;
}

.patient-home__links {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.patient-home__tile {
  min-height: 72px;
  padding: var(--space-3, 12px);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  text-decoration: none;
  font-size: 14px;
  font-weight: 600;
}

.patient-home__minis {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  padding: var(--space-4, 16px) var(--space-3, 12px) var(--space-6, 24px);
}

.patient-home__mini {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-decoration: none;
  color: inherit;
}

.patient-home__mini-ring {
  position: relative;
  width: 64px;
  height: 64px;
}

.patient-home__mini-val {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 700;
}

.patient-home__mini-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--pk-sub);
}

.patient-home__minis-chip {
  position: absolute;
  right: 12px;
  bottom: 4px;
}

.patient-home__more-q {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  margin-top: 8px;
  text-decoration: none;
}

.patient-home__stagebar {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
}

.patient-home__stagedot {
  height: 8px;
  border-radius: 4px;
  background: var(--pk-soft);
}

.patient-home__stagedot--on {
  background: var(--pk-pri);
}

@media (prefers-reduced-motion: reduce) {
  .patient-home__arc,
  .patient-home__mood {
    transition: none;
  }
}
</style>
