<template>
  <div class="patient-notices" data-testid="patient-notices">
    <h1>{{ t("patientNotices.title") }}</h1>
    <AppLoadingState v-if="loading" />
    <p v-else-if="failed" role="alert" data-testid="patient-notices-error">{{ t("patientNotices.error") }}</p>
    <p v-else-if="items.length === 0" data-testid="patient-notices-none">{{ t("patientNotices.none") }}</p>
    <ul v-else class="patient-notices__list">
      <li v-for="n in items" :key="n.id" class="patient-notices__card" :class="{ 'patient-notices__card--unread': !n.read_at }" data-testid="patient-notice-item">
        <div class="patient-notices__head">
          <strong>{{ n.title }}</strong>
          <span v-if="!n.read_at" class="patient-notices__new" data-testid="patient-notice-unread">{{ t("patientNotices.unread") }}</span>
        </div>
        <p v-if="n.body">{{ n.body }}</p>
        <span class="patient-notices__date">{{ formatDate(n.created_at) }}</span>
        <AppButton v-if="!n.read_at" variant="text" class="text-none align-self-start" data-testid="patient-notice-read" @click="read(n.id)">
          {{ t("patientNotices.markRead") }}
        </AppButton>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../components/AppButton.vue";
import AppLoadingState from "../components/AppLoadingState.vue";
import { dateLocale, fetchNotices, markNoticeRead, type PatientNotice } from "../patient/api";
import { refreshUnreadNotices } from "../patient/notices";

/** Avisos: the notices the clinic sent the patient, newest first, with mark-as-read (NEO-346). */
const { t, locale } = useI18n();

const loading = ref(true);
const failed = ref(false);
const items = ref<PatientNotice[]>([]);

const formatDate = (iso: string): string => new Intl.DateTimeFormat(dateLocale(locale.value), { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

async function read(id: string): Promise<void> {
  try {
    const row = await markNoticeRead(id);
    items.value = items.value.map((n) => (n.id === id ? row : n));
    await refreshUnreadNotices();
  } catch (err) {
    reportCaught(err);
    failed.value = true;
  }
}

onMounted(async () => {
  try {
    items.value = (await fetchNotices()).items;
  } catch (err) {
    reportCaught(err);
    failed.value = true;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.patient-notices {
  padding: var(--space-6, 24px) var(--space-4, 16px);
  padding-bottom: 112px;
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
  max-width: 560px;
  margin: 0 auto;
}
.patient-notices h1 {
  font-size: 1.75rem;
  margin: 0;
}
.patient-notices p {
  margin: 0;
}
.patient-notices__list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 12px);
}
.patient-notices__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2, 8px);
  padding: var(--space-5, 20px);
  border-radius: 24px;
  background: rgba(var(--v-theme-surface), 0.9);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.patient-notices__card--unread {
  border-color: rgba(var(--v-theme-primary), 0.4);
}
.patient-notices__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3, 12px);
}
.patient-notices__new {
  padding: 2px 10px;
  border-radius: 12px;
  background: rgba(var(--v-theme-primary), 0.14);
  color: rgb(var(--v-theme-primary));
  font-size: 0.75rem;
  font-weight: 600;
}
.patient-notices__date {
  color: rgba(var(--v-theme-on-surface), 0.72);
  font-size: 0.8125rem;
}
</style>
