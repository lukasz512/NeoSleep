<template>
  <div class="patient-assistant" data-testid="patient-assistant">
    <h1>{{ t("patientAssistant.title") }}</h1>
    <PatientDemoChip v-if="ASSISTANT_IS_SAMPLE" />

    <form class="patient-assistant__search pk-card pk-card--enter" novalidate @submit.prevent="send">
      <input
        v-model="query"
        class="patient-assistant__input"
        type="text"
        :aria-label="t('patientAssistant.inputLabel')"
        :placeholder="t('patientAssistant.placeholder')"
        :disabled="!consented"
        data-testid="assistant-input"
      />
      <button type="submit" class="patient-assistant__send" :disabled="!consented || !query.trim()" :aria-label="t('patientAssistant.send')" data-testid="assistant-send">
        <span aria-hidden="true">↑</span>
      </button>
    </form>

    <section v-if="!consented" class="patient-assistant__card pk-card pk-card--enter" data-testid="assistant-privacy">
      <h2>{{ t("patientAssistant.privacyTitle") }}</h2>
      <p>{{ t("patientAssistant.privacyBody") }}</p>
      <AppButton color="primary" size="large" block class="text-none" data-testid="assistant-accept" @click="consented = true">
        {{ t("patientAssistant.accept") }}
      </AppButton>
    </section>

    <section v-else-if="!entry" class="patient-assistant__suggestions" data-testid="assistant-suggestions">
      <p class="patient-assistant__hint">{{ t("patientAssistant.hint") }}</p>
      <button
        v-for="(e, i) in ASSISTANT_ENTRIES"
        :key="e.id"
        type="button"
        class="patient-assistant__chip pk-card pk-card--enter"
        :style="{ '--o': i + 1 }"
        :data-testid="`assistant-quick-${e.id}`"
        @click="ask(t(e.question), e)"
      >
        {{ t(e.question) }}
      </button>
    </section>

    <section v-else class="patient-assistant__thread" data-testid="assistant-thread">
      <div class="patient-assistant__asked" data-testid="assistant-asked">{{ asked }}</div>
      <div class="patient-assistant__answer pk-card pk-card--enter" role="status" aria-live="polite" data-testid="assistant-answer">
        <span :class="{ 'patient-assistant__caret': typing }">{{ shown }}</span>
      </div>
      <template v-if="!typing">
        <div class="patient-assistant__sources">
          <span v-for="s in entry.sources" :key="s" class="patient-assistant__source">{{ t(s) }}</span>
        </div>
        <AppButton color="primary" size="large" block class="text-none" data-testid="assistant-action" @click="router.push(entry.to)">
          {{ t(entry.action) }}
        </AppButton>
        <button type="button" class="patient-assistant__again" data-testid="assistant-again" @click="reset">
          {{ t("patientAssistant.again") }}
        </button>
      </template>
    </section>

    <p v-if="entry && !typing" class="patient-assistant__disclaimer" data-testid="assistant-disclaimer">{{ t("patientAssistant.disclaimer") }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import PatientDemoChip from "../components/PatientDemoChip.vue";
import { ASSISTANT_ENTRIES, ASSISTANT_IS_SAMPLE, matchAssistantEntry, type AssistantEntry } from "../patient/assistantSample";

const { t } = useI18n();
const router = useRouter();

const consented = ref(false);
const query = ref("");
const asked = ref("");
const entry = ref<AssistantEntry | null>(null);
const typed = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

const full = computed(() => (entry.value ? t(entry.value.answer) : ""));
const shown = computed(() => full.value.slice(0, typed.value));
const typing = computed(() => typed.value < full.value.length);

function stopTyping(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function ask(text: string, hit?: AssistantEntry): void {
  stopTyping();
  asked.value = text;
  entry.value = hit ?? matchAssistantEntry(text);
  query.value = "";
  if (prefersReducedMotion()) {
    typed.value = full.value.length;
    return;
  }
  typed.value = 0;
  timer = setInterval(() => {
    typed.value += 4;
    if (typed.value >= full.value.length) stopTyping();
  }, 28);
}

function send(): void {
  const text = query.value.trim();
  if (consented.value && text) ask(text);
}

function reset(): void {
  stopTyping();
  entry.value = null;
  typed.value = 0;
  asked.value = "";
}

onBeforeUnmount(stopTyping);
</script>

<style scoped>
.patient-assistant { display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
.patient-assistant > * { width: 100%; }
.patient-assistant > .patient-demo-chip { width: auto; }
.patient-assistant__search { display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 16px; }
.patient-assistant__input { flex: 1; min-width: 0; border: 0; background: transparent; outline: none; font-size: 16px; color: var(--pk-ink); }
.patient-assistant__send { width: 44px; height: 44px; flex: none; border: 0; border-radius: 22px; background: var(--pk-pri); color: var(--pk-onpri); font-size: 20px; }
.patient-assistant__send:disabled { opacity: 0.4; }
.patient-assistant__card { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
.patient-assistant__card p { font-size: 14px; line-height: 1.55; margin: 0; }
.patient-assistant__hint { font-size: 12px; font-weight: 600; color: var(--pk-sub); margin: 0; }
.patient-assistant__suggestions, .patient-assistant__thread { display: flex; flex-direction: column; gap: 12px; }
.patient-assistant__chip { text-align: left; padding: 16px; font-size: 16px; font-weight: 600; color: var(--pk-ink); border: 0; }
.patient-assistant__asked { align-self: flex-end; max-width: 85%; padding: 12px 16px; border-radius: 20px 20px 4px 20px; background: var(--pk-pri); color: var(--pk-onpri); font-size: 16px; font-weight: 600; }
.patient-assistant__answer { padding: 16px; font-size: 16px; line-height: 1.55; color: var(--pk-ink); }
.patient-assistant__caret::after { content: "▍"; color: var(--pk-pri); animation: pa-blink 1s steps(2) infinite; }
.patient-assistant__sources { display: flex; gap: 8px; flex-wrap: wrap; }
.patient-assistant__source { padding: 8px 12px; border-radius: 16px; font-size: 12px; font-weight: 700; background: var(--pk-soft); color: var(--pk-pri); }
.patient-assistant__again { min-height: 44px; border: 0; background: transparent; font-size: 16px; font-weight: 600; color: var(--pk-pri); }
.patient-assistant__disclaimer { font-size: 12px; text-align: center; color: var(--pk-sub); margin: 0; }
@keyframes pa-blink { to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .patient-assistant__caret::after { animation: none; } }
</style>
