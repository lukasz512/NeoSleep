<template>
  <div class="patient-more" data-testid="patient-more">
    <h1>{{ t("patientMore.title") }}</h1>
    <RouterLink
      v-for="link in PATIENT_MORE_LINKS"
      :key="link.key"
      :to="link.to"
      class="patient-more__card patient-more__link"
      :data-testid="`patient-more-${link.key}`"
    >
      <strong>{{ t(link.labelKey) }}</strong>
    </RouterLink>
    <AppLoadingState v-if="loading" />
    <p v-else-if="failed" role="alert" data-testid="patient-more-error">{{ t("patientMore.error") }}</p>
    <template v-else>
      <section class="patient-more__card" data-testid="patient-studies">
        <h2>{{ t("patientMore.studies") }}</h2>
        <p v-if="studies.length === 0">{{ t("patientMore.studiesNone") }}</p>
        <ul v-else>
          <li v-for="s in studies" :key="s.id" data-testid="patient-study-item">
            <strong>{{ s.study_type || t("patientMore.studyFallback") }}</strong>
            <span>{{ [s.study_date ? formatDate(s.study_date) : null, s.status].filter(Boolean).join(" · ") }}</span>
          </li>
        </ul>
      </section>
      <section class="patient-more__card" data-testid="patient-documents">
        <h2>{{ t("patientMore.documents") }}</h2>
        <p v-if="documents.length === 0">{{ t("patientMore.documentsNone") }}</p>
        <ul v-else>
          <li v-for="d in documents" :key="d.id" data-testid="patient-document-item">
            <strong>{{ d.filename }}</strong>
            <span>{{ formatDate(d.created_at) }}</span>
          </li>
        </ul>
      </section>
      <section class="patient-more__card" data-testid="patient-consents">
        <h2>{{ t("patientMore.consents") }}</h2>
        <p v-if="consents.length === 0">{{ t("patientMore.consentsNone") }}</p>
        <ul v-else>
          <li v-for="c in consents" :key="c.id" data-testid="patient-consent-item">
            <strong>{{ c.purpose }}</strong>
            <span>{{ c.withdrawn_at ? t("patientMore.withdrawn") : t("patientMore.granted", { date: formatDate(c.granted_at) }) }}</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppLoadingState from "../components/AppLoadingState.vue";
import { PATIENT_MORE_LINKS } from "../patient/nav";
import {
  dateLocale,
  fetchConsents,
  fetchDocuments,
  fetchStudies,
  type PatientConsent,
  type PatientDocument,
  type PatientStudy,
} from "../patient/api";

/** Más: what is on the patient's file, read-only: studies (Mi camino), documents and consents (NEO-337). */
const { t, locale } = useI18n();

const loading = ref(true);
const failed = ref(false);
const studies = ref<PatientStudy[]>([]);
const documents = ref<PatientDocument[]>([]);
const consents = ref<PatientConsent[]>([]);

const formatDate = (iso: string): string => new Intl.DateTimeFormat(dateLocale(locale.value), { dateStyle: "medium" }).format(new Date(iso));

onMounted(async () => {
  try {
    [studies.value, documents.value, consents.value] = await Promise.all([fetchStudies(), fetchDocuments(), fetchConsents()]);
  } catch (err) {
    reportCaught(err);
    failed.value = true;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.patient-more {
  padding: var(--space-6, 24px) var(--space-4, 16px);
  padding-bottom: 112px;
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
  max-width: 560px;
  margin: 0 auto;
}
.patient-more h1 {
  font-size: 1.75rem;
  margin: 0;
}
.patient-more h2 {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}
.patient-more p {
  margin: 0;
}
.patient-more__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 12px);
  padding: var(--space-5, 20px);
  border-radius: 24px;
  background: rgba(var(--v-theme-surface), 0.9);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.patient-more__link {
  text-decoration: none;
  color: inherit;
}
.patient-more__card ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 12px);
}
.patient-more__card li {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.patient-more__card li span {
  color: rgba(var(--v-theme-on-surface), 0.72);
}
</style>
