<template>
  <section v-if="pending.length" class="visit-requests" data-testid="visit-requests" :aria-label="t('app.patients.detail.visitRequest.title')">
    <h2 class="visit-requests__title">{{ t("app.patients.detail.visitRequest.title") }}</h2>
    <p class="visit-requests__body">{{ t("app.patients.detail.visitRequest.body") }}</p>
    <div v-for="r in pending" :key="r.id" class="visit-requests__item" data-testid="visit-request">
      <p v-if="r.note" class="visit-requests__note">{{ t("app.patients.detail.visitRequest.note", { note: r.note }) }}</p>
      <div class="visit-requests__slots">
        <AppButton
          v-for="slot in r.preferred_slots"
          :key="slot"
          color="primary"
          variant="tonal"
          class="text-none"
          :loading="busy === r.id"
          :data-testid="`visit-request-confirm`"
          @click="answer(r.id, 'confirm', slot)"
        >
          {{ t("app.patients.detail.visitRequest.confirm", { when: formatWhen(slot) }) }}
        </AppButton>
      </div>
      <AppButton variant="text" class="text-none" :disabled="busy === r.id" data-testid="visit-request-decline" @click="answer(r.id, 'decline')">
        {{ t("app.patients.detail.visitRequest.decline") }}
      </AppButton>
    </div>
    <p v-if="failed" class="visit-requests__error" role="alert">{{ t("app.patients.detail.visitRequest.error") }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import { intlLocale } from "@i18n/language-options";
import AppButton from "../AppButton.vue";
import { apiFetch } from "../../composables/useApi";

/**
 * The patient's pending visit requests (NEO-338): the clinic confirms one of the offered times, which books
 * the visit through the calendar's own command, or declines. Shows nothing when there is no pending request.
 */
interface VisitRequest {
  id: string;
  preferred_slots: string[];
  note: string | null;
}

const props = defineProps<{ patientId: string; active?: boolean }>();
const emit = defineEmits<{ answered: [] }>();
const { t, locale } = useI18n();

const pending = ref<VisitRequest[]>([]);
const busy = ref<string | null>(null);
const failed = ref(false);

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale.value), { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

async function load(): Promise<void> {
  try {
    const res = await apiFetch(`/api/v1/appointment-requests?status=pending&patient_id=${encodeURIComponent(props.patientId)}`, { handleErrors: false });
    if (res.ok) pending.value = (await res.json()) as VisitRequest[];
  } catch (err) {
    reportCaught(err, { where: "PatientVisitRequests.load", level: "warn" });
  }
}

async function answer(id: string, action: "confirm" | "decline", startAt?: string): Promise<void> {
  busy.value = id;
  failed.value = false;
  try {
    const res = await apiFetch(`/api/v1/appointment-requests/${encodeURIComponent(id)}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action === "confirm" ? { start_at: startAt, grant_access: true } : {}),
      handleErrors: false,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await load();
    emit("answered");
  } catch (err) {
    failed.value = true;
    reportCaught(err, { where: "PatientVisitRequests.answer", level: "warn" });
  } finally {
    busy.value = null;
  }
}

onMounted(load);
watch(() => props.active, (on) => on && void load());
</script>

<style scoped>
.visit-requests {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  margin-bottom: 16px;
  border: 1px solid rgb(var(--v-theme-primary), 0.3);
  border-radius: 16px;
  background: rgb(var(--v-theme-primary), 0.06);
}
.visit-requests__title {
  font-size: 1rem;
  font-weight: 600;
}
.visit-requests__body,
.visit-requests__note {
  margin: 0;
  color: rgb(var(--v-theme-on-surface), 0.7);
}
.visit-requests__item,
.visit-requests__slots {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.visit-requests__error {
  margin: 0;
  color: rgb(var(--v-theme-error-ink));
}
</style>
