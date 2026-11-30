<template>
  <div class="practitioner-emails" data-testid="practitioner-emails">
    <AppErrorState
      v-if="loadError"
      :error="loadFailure"
      :subtitle="t('user.hcp.detail.emails.loadError')"
      :refresh-label="t('app.errorState.refresh')"
      :loading="loading"
      @refresh="load"
    />
    <EmailSendList v-else-if="loaded" :sends="sends" :format-date-time="formatDateTime" recipient="practitioner" />
  </div>
</template>

<script setup lang="ts">
import { reportCaught, reportFailedResponse } from "@api";
import { intlLocale } from "@i18n/language-options";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { apiFetch } from "../../composables/useApi";
import type { EmailSend } from "../../composables/emailSend";
import AppErrorState from "../AppErrorState.vue";
import EmailSendList from "../email/EmailSendList.vue";

/** Every email the platform sent to this doctor and what became of it (NEO-280). */
const props = defineProps<{ practitionerId: string }>();

const { t, locale } = useI18n();
const sends = ref<EmailSend[]>([]);
const loading = ref(false);
const loaded = ref(false);
const loadError = ref(false);
const loadFailure = ref<unknown>(null);

const dateLocale = computed(() => intlLocale(locale.value));

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat(dateLocale.value, { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

async function load() {
  loading.value = true;
  loadError.value = false;
  loadFailure.value = null;
  try {
    const res = await apiFetch(`/api/v1/practitioner/${props.practitionerId}/email-sends`, { handleErrors: false });
    if (res.ok) {
      sends.value = ((await res.json()) as { sends: EmailSend[] }).sends;
    } else {
      loadFailure.value = await reportFailedResponse(res, { where: "PractitionerEmailsPanel.load" });
      loadError.value = true;
    }
  } catch (err) {
    reportCaught(err, { where: "PractitionerEmailsPanel.load" });
    loadFailure.value = err;
    loadError.value = true;
  } finally {
    loading.value = false;
    loaded.value = true;
  }
}

onMounted(load);
watch(() => props.practitionerId, load);
</script>
