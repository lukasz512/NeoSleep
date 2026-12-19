<template>
  <div class="patient-home" data-testid="patient-home">
    <AppLoadingState v-if="loading" />
    <template v-else>
      <h1 class="patient-home__greeting" data-testid="patient-greeting">
        {{ me?.first_name ? t("patientHome.greeting", { name: me.first_name }) : t("patientHome.greetingNoName") }}
      </h1>

      <section class="patient-home__card" :aria-label="t('patientHome.nextVisit')" data-testid="patient-next-visit">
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

      <AppButton variant="text" class="text-none" data-testid="patient-signout" @click="signOut">
        {{ t("patientHome.signOut") }}
      </AppButton>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../components/AppButton.vue";
import AppLoadingState from "../components/AppLoadingState.vue";
import { usePatientSession } from "../patient/session";
import { dateLocale, fetchAppointments, fetchMe, type PatientAppointment, type PatientMe } from "../patient/api";

/** Inicio: a greeting by first name and the next visit, or one button to ask for one (NEO-336). */
const { t, locale } = useI18n();
const router = useRouter();
const session = usePatientSession();

const loading = ref(true);
const me = ref<PatientMe | null>(null);
const appointments = ref<PatientAppointment[]>([]);

const next = computed(() => {
  const now = Date.now();
  return appointments.value
    .filter((a) => a.status === "scheduled" && Date.parse(a.start_at) >= now)
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))[0];
});

function formatWhen(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(dateLocale(locale.value), { dateStyle: "full", timeStyle: "short", timeZone }).format(new Date(iso));
}

onMounted(async () => {
  try {
    [me.value, appointments.value] = await Promise.all([fetchMe(), fetchAppointments()]);
  } catch (err) {
    reportCaught(err, { where: "patient.home", level: "warn" });
  } finally {
    loading.value = false;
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
  border-radius: 24px;
  background: rgba(var(--v-theme-surface), 0.9);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}

.patient-home__card h2 {
  font-size: 0.9375rem;
  font-weight: 600;
  margin: 0;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.patient-home__card p {
  margin: 0;
}

.patient-home__when {
  font-size: 1.25rem;
  font-weight: 600;
}
</style>
