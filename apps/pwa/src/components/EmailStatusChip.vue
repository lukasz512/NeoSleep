<template>
  <span class="email-status" :class="`email-status--${tone}`" :title="detail ?? undefined" data-testid="email-status-chip">
    {{ t(`app.clinical.email.status.${status}`) }}
    <span v-if="clickText" class="email-status__click" data-testid="email-click-device">· {{ clickText }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EmailClickInfo, EmailSendStatus } from "../composables/usePatientChecklist";

/**
 * Delivery status of one sent email (NEO-190, NEO-273). One component and one
 * wording for every recipient type: the patient email log and the doctor
 * invite log both render it.
 */
const props = defineProps<{
  status: EmailSendStatus;
  /** Provider detail (bounce reason, ...); shown as a tooltip. */
  detail?: string | null;
  /** NEO-280: latest click, shown as device, browser and OS. */
  click?: EmailClickInfo | null;
}>();
const { t } = useI18n();

const clickText = computed(() => {
  const c = props.click;
  if (!c) return "";
  return [t(`app.clinical.email.click.device.${c.device_type}`), c.browser, c.os].filter(Boolean).join(" · ");
});

const tone = computed<"ok" | "warn" | "bad" | "neutral">(() => {
  if (props.status === "delivered" || props.status === "opened" || props.status === "clicked") return "ok";
  if (props.status === "delayed") return "warn";
  if (props.status === "sent") return "neutral";
  return "bad";
});
</script>

<style scoped>
/* Text stays on-surface (readable in light and dark); the tone shows as border and dot. */
.email-status {
  --tone: var(--v-theme-on-surface);
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  color: rgba(var(--v-theme-on-surface), 0.87);
  background: rgba(var(--tone), 0.12);
  border: 1px solid rgba(var(--tone), 0.6);
}
.email-status::before {
  content: "";
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgb(var(--tone));
}
.email-status--ok {
  --tone: var(--v-theme-success);
}
.email-status--warn {
  --tone: var(--v-theme-warning);
}
.email-status--bad {
  --tone: var(--v-theme-error);
}
</style>
