<template>
  <div class="patient-tasks" data-testid="patient-tasks">
    <h1>{{ t("patientTasks.title") }}</h1>
    <AppLoadingState v-if="loading" />
    <p v-else-if="failed" role="alert" data-testid="patient-tasks-error">{{ t("patientTasks.error") }}</p>
    <p v-else-if="items.length === 0" data-testid="patient-tasks-none">{{ t("patientTasks.none") }}</p>
    <template v-else>
      <p class="patient-tasks__intro">{{ t("patientTasks.intro") }}</p>
      <p v-if="startFailed" role="alert" data-testid="patient-tasks-start-error">{{ t("patientTasks.startError") }}</p>
      <ul class="patient-tasks__list">
        <li v-for="task in items" :key="task.key" class="patient-tasks__card" data-testid="patient-task-item">
          <div class="patient-tasks__text">
            <strong>{{ task.label }}</strong>
            <span class="patient-tasks__kind">{{ t(task.kind === "consent" ? "patientTasks.kindConsent" : "patientTasks.kindForm") }}</span>
          </div>
          <AppButton color="primary" class="text-none" :disabled="starting" data-testid="patient-task-start" @click="start([task.key])">
            {{ t("patientTasks.start") }}
          </AppButton>
        </li>
      </ul>
      <AppButton v-if="items.length > 1" variant="text" class="text-none align-self-start" :disabled="starting" data-testid="patient-task-start-all" @click="start()">
        {{ t("patientTasks.startAll") }}
      </AppButton>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../components/AppButton.vue";
import AppLoadingState from "../components/AppLoadingState.vue";
import { fetchTasks, startTasks, type PatientTask } from "../patient/api";

/**
 * Tareas: what the patient can still fill in or sign (NEO-347). Starting one opens the same questionnaire and
 * consent flow the clinic's QR opens (/q), so the text, signature and signed PDF are identical.
 */
const { t } = useI18n();

const loading = ref(true);
const failed = ref(false);
const startFailed = ref(false);
const starting = ref(false);
const items = ref<PatientTask[]>([]);

async function start(keys?: string[]): Promise<void> {
  starting.value = true;
  startFailed.value = false;
  try {
    const { token } = await startTasks(keys);
    window.location.assign(`/q#${token}`);
  } catch (err) {
    reportCaught(err);
    startFailed.value = true;
    starting.value = false;
  }
}

onMounted(async () => {
  try {
    items.value = (await fetchTasks()).items;
  } catch (err) {
    reportCaught(err);
    failed.value = true;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.patient-tasks {
  padding: var(--space-6, 24px) var(--space-4, 16px);
  padding-bottom: 112px;
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
  max-width: 560px;
  margin: 0 auto;
}
.patient-tasks h1 {
  font-size: 1.75rem;
  margin: 0;
}
.patient-tasks p {
  margin: 0;
}
.patient-tasks__intro {
  color: rgba(var(--v-theme-on-surface), 0.72);
}
.patient-tasks__list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-3, 12px);
}
.patient-tasks__card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3, 12px);
  padding: var(--space-5, 20px);
  border-radius: 24px;
  background: rgba(var(--v-theme-surface), 0.9);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
.patient-tasks__text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.patient-tasks__kind {
  color: rgba(var(--v-theme-on-surface), 0.72);
  font-size: 0.8125rem;
}
</style>
