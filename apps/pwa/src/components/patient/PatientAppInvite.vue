<template>
  <section class="app-invite" data-testid="app-invite" :aria-label="t('app.patients.detail.appInvite.title')">
    <h2 class="app-invite__title">{{ t("app.patients.detail.appInvite.title") }}</h2>
    <p class="app-invite__body" data-testid="app-invite-status">{{ statusText }}</p>
    <AppButton color="primary" variant="tonal" class="text-none" :loading="busy" :disabled="!hasEmail" data-testid="app-invite-send" @click="send">
      {{ t(status === "none" ? "app.patients.detail.appInvite.send" : "app.patients.detail.appInvite.resend") }}
    </AppButton>
    <p v-if="!hasEmail" class="app-invite__body">{{ t("app.patients.detail.appInvite.noEmail") }}</p>
    <p v-if="failed" class="app-invite__error" role="alert">{{ t("app.patients.detail.appInvite.error") }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../AppButton.vue";
import { apiFetch } from "../../composables/useApi";

/** NEO-344: the clinic sends the one-time link that opens the patient app, and sees what became of it. */
type InviteState = "none" | "sent" | "used" | "expired";

const props = defineProps<{ patientId: string; email?: string | null }>();
const { t } = useI18n();

const status = ref<InviteState>("none");
const sentTo = ref("");
const busy = ref(false);
const failed = ref(false);

const hasEmail = computed(() => Boolean(props.email?.trim()));
const statusText = computed(() => t(`app.patients.detail.appInvite.status.${status.value}`, { to: sentTo.value }));

async function load(): Promise<void> {
  try {
    const res = await apiFetch(`/api/v1/patient/${encodeURIComponent(props.patientId)}/app-invite`, { handleErrors: false });
    if (!res.ok) return;
    const body = (await res.json()) as { status: InviteState; sent_to?: string };
    status.value = (["none", "sent", "used", "expired"] as const).find((v) => v === body.status) ?? "none";
    sentTo.value = body.sent_to ?? "";
  } catch (err) {
    reportCaught(err, { where: "PatientAppInvite.load", level: "warn" });
  }
}

async function send(): Promise<void> {
  busy.value = true;
  failed.value = false;
  try {
    const res = await apiFetch(`/api/v1/patient/${encodeURIComponent(props.patientId)}/app-invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      handleErrors: false,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await load();
  } catch (err) {
    failed.value = true;
    reportCaught(err, { where: "PatientAppInvite.send", level: "warn" });
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.app-invite {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 16px;
  margin-bottom: 16px;
  border: 1px solid rgb(var(--v-theme-on-surface), 0.12);
  border-radius: 16px;
}
.app-invite__title {
  font-size: 1rem;
  font-weight: 600;
}
.app-invite__body {
  margin: 0;
  overflow-wrap: anywhere;
  color: rgb(var(--v-theme-on-surface), 0.7);
}
.app-invite__error {
  margin: 0;
  color: rgb(var(--v-theme-error-ink));
}
</style>
