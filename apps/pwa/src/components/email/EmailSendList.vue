<template>
  <p v-if="!sends.length" class="email-list__muted">{{ t("app.clinical.email.historyEmpty") }}</p>
  <ul v-else class="email-list">
    <li v-for="send in sends" :key="send.id" class="email-list__row" :data-testid="`send-email-row-${send.status}`">
      <span class="email-list__what">{{ t(`app.clinical.email.kind.${send.kind}`) }} · {{ send.sent_to_masked }}</span>
      <span class="email-list__when">{{ formatDateTime(send.created_at) }}</span>
      <span v-if="send.last_click" class="email-list__click" data-testid="send-email-click">{{ clickLine(send) }}</span>
      <span class="email-list__status" :class="`email-list__status--${emailStatusTone(send.status)}`" :title="send.status_detail ?? undefined">
        {{ statusLabel(send) }}
      </span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import type { EmailSend } from "../../composables/emailSend";
import { emailStatusTone, emailClickDevice } from "../../composables/emailSend";

const props = defineProps<{
  sends: EmailSend[];
  formatDateTime: (value: string) => string;
  /** Patients get "probably read" for opened: an open is only a hint (image blockers, Apple Mail privacy). */
  recipient?: "patient" | "practitioner";
}>();

const { t } = useI18n();

function statusLabel(send: EmailSend): string {
  if (send.status === "opened" && props.recipient === "patient") return t("app.clinical.email.status.openedProbably");
  return t(`app.clinical.email.status.${send.status}`);
}

function clickLine(send: EmailSend): string {
  const click = send.last_click;
  if (!click) return "";
  const device = [t(`app.clinical.email.device.${click.device_type}`), emailClickDevice(click)].filter(Boolean).join(" · ");
  const key = send.click_count > 1 ? "app.clinical.email.clickedMany" : "app.clinical.email.clickedOne";
  return t(key, { device, when: props.formatDateTime(click.clicked_at), count: send.click_count });
}
</script>

<style scoped>
.email-list__muted {
  margin: 4px 0 0;
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
.email-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.email-list__row {
  display: grid;
  grid-template-columns: 1fr auto;
  grid-template-areas: "what status" "when status" "click click";
  column-gap: 12px;
  font-size: 0.875rem;
}
.email-list__what {
  grid-area: what;
}
.email-list__when,
.email-list__click {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
.email-list__when {
  grid-area: when;
}
.email-list__click {
  grid-area: click;
}
.email-list__status {
  grid-area: status;
  align-self: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: rgba(var(--v-theme-on-surface), 0.08);
}
.email-list__status--ok {
  background: rgba(var(--v-theme-success), 0.14);
  color: rgb(var(--v-theme-success));
}
.email-list__status--warn {
  background: rgba(var(--v-theme-warning), 0.16);
  color: rgb(var(--v-theme-warning));
}
.email-list__status--bad {
  background: rgba(var(--v-theme-error), 0.14);
  color: rgb(var(--v-theme-error));
}
</style>
