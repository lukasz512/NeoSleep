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

    <nav v-if="consented" class="patient-assistant__quick" :aria-label="t('patientAssistant.quickLabel')" data-testid="assistant-quickrow">
      <button
        v-for="q in QUICK_LINKS"
        :key="q.id"
        type="button"
        class="patient-assistant__qa pk-card"
        :data-testid="`assistant-qa-${q.id}`"
        @click="router.push(q.to)"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path :d="q.icon" /></svg>
        <span>{{ t(`patientAssistant.quick.${q.id}`) }}</span>
        <PatientDemoChip v-if="q.sample" />
      </button>
    </nav>

    <section v-if="!consented" class="patient-assistant__card pk-card pk-card--enter" data-testid="assistant-privacy">
      <h2>{{ t("patientAssistant.privacyTitle") }}</h2>
      <p>{{ t("patientAssistant.privacyBody") }}</p>
      <button type="button" class="pk-cta" data-testid="assistant-accept" @click="consented = true">
        {{ t("patientAssistant.accept") }}
      </button>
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

/** Quick links shown after consent. Orders has no screen yet: it lands on More and is marked as sample. */
const QUICK_LINKS = [
  { id: "appointments", to: "/p/cita", sample: false, icon: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4" },
  { id: "tasks", to: "/p/tareas", sample: false, icon: "M5 7l2 2 3-3M13 8h6M5 16l2 2 3-3M13 17h6" },
  { id: "orders", to: "/p/mas", sample: true, icon: "M6 8h12l1 12H5zM9 8V6a3 3 0 0 1 6 0v2" },
  { id: "pain", to: "/p/dolor", sample: false, icon: "M12 4c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z" },
] as const;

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
.patient-assistant { padding: 16px 16px 112px; display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }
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
.patient-assistant__quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.patient-assistant__qa { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px; min-height: 76px; min-width: 44px; padding: 12px 4px; font-size: 12px; font-weight: 600; color: var(--pk-ink); border: 0; text-align: center; }
.patient-assistant__qa svg { fill: none; stroke: var(--pk-pri); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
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
