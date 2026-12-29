<template>
  <div class="patient-night" data-testid="patient-night">
    <section v-if="mode === 'record'" class="patient-night__record pk-card pk-card--enter" data-testid="patient-night-record">
      <div class="patient-night__status">
        <span class="patient-night__dot" :class="{ 'patient-night__dot--idle': !running }" aria-hidden="true"></span>
        <span>{{ t("patientNight.recording") }}</span>
        <PatientDemoChip />
      </div>
      <p class="patient-night__elapsed" role="timer" data-testid="patient-night-elapsed">{{ elapsedText }}</p>
      <p class="patient-night__note">{{ t("patientNight.audioStays") }}</p>
      <div class="patient-night__actions">
        <AppButton variant="text" size="large" class="text-none" data-testid="patient-night-cancel" @click="cancel">
          {{ t("patientNight.cancel") }}
        </AppButton>
        <button
          type="button"
          class="patient-night__hold"
          :class="{ 'patient-night__hold--on': holding }"
          :aria-label="t('patientNight.holdAria')"
          data-testid="patient-night-hold"
          @pointerdown.prevent="holdStart"
          @pointerup="holdEnd"
          @pointerleave="holdEnd"
          @pointercancel="holdEnd"
          @keydown.enter.prevent="finish"
          @keydown.space.prevent="finish"
        >
          <span class="patient-night__hold-label">{{ t("patientNight.hold") }}</span>
        </button>
      </div>
    </section>

    <template v-else>
      <h1 class="patient-night__title">{{ t("patientNight.title") }}</h1>
      <section class="patient-night__card pk-card pk-card--enter" data-testid="patient-night-detail">
        <div class="patient-night__head">
          <PatientDemoChip v-if="NIGHT_IS_SAMPLE" />
        </div>
        <div class="patient-night__ring-wrap">
          <svg viewBox="0 0 120 120" width="160" height="160" role="img" :aria-label="t('patientNight.ringAria', { pct: NIGHT_SAMPLE.calmPct })" data-testid="patient-night-ring">
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--pk-soft)" stroke-width="12" />
            <circle
              class="patient-night__arc"
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="var(--pk-pri)"
              stroke-width="12"
              stroke-linecap="round"
              :stroke-dasharray="`${arc} 100`"
              pathLength="100"
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div class="patient-night__ring-text">
            <strong data-testid="patient-night-calm">{{ NIGHT_SAMPLE.calmPct }}%</strong>
            <span>{{ t("patientNight.calmLabel") }}</span>
          </div>
        </div>

        <div class="patient-night__row">
          <h2>{{ t("patientNight.momentToMoment") }}</h2>
          <span class="patient-night__hint" data-testid="patient-night-block-text">{{ blockText }}</span>
        </div>
        <div class="patient-night__timeline" data-testid="patient-night-timeline">
          <button
            v-for="(level, i) in NIGHT_SAMPLE.blocks"
            :key="i"
            type="button"
            class="patient-night__block"
            :class="[`patient-night__block--${level}`, { 'patient-night__block--dim': blockAt !== null && blockAt !== i }]"
            :style="{ height: `${NIGHT_SAMPLE.heights[i]}px` }"
            :aria-label="`${clockAt(i)} ${t(`patientNight.level.${level}`)}`"
            :aria-pressed="blockAt === i"
            @click="blockAt = blockAt === i ? null : i"
          ></button>
        </div>
        <div class="patient-night__axis" aria-hidden="true">
          <span v-for="tick in ticks" :key="tick">{{ tick }}</span>
        </div>
      </section>

      <section class="patient-night__card pk-card pk-card--enter" style="--o: 1" data-testid="patient-night-moments">
        <div class="patient-night__row">
          <h2>{{ t("patientNight.listen") }}</h2>
          <span class="patient-night__hint">{{ t("patientNight.noRealAudio") }}</span>
        </div>
        <ul class="patient-night__moments">
          <li v-for="m in NIGHT_SAMPLE.moments" :key="m.time" class="patient-night__moment">
            <span class="patient-night__play" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16"><path d="M8 5l11 7-11 7z" fill="currentColor" /></svg>
            </span>
            <strong>{{ m.time }}</strong>
            <span>{{ t(`patientNight.moment.${m.kind}`) }}</span>
          </li>
        </ul>
      </section>

      <p class="patient-night__disclaimer" data-testid="patient-night-disclaimer">{{ t("patientNight.disclaimer") }}</p>

      <AppButton color="primary" size="large" block class="text-none" data-testid="patient-night-again" @click="again">
        {{ t("patientNight.recordAgain") }}
      </AppButton>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import AppButton from "../components/AppButton.vue";
import PatientDemoChip from "../components/PatientDemoChip.vue";
import { NIGHT_IS_SAMPLE, NIGHT_SAMPLE, clockAt } from "../patient/nightSample";

/**
 * Patient "Grabar mi noche": a demo recorder and the night detail, one view with two sub-states (CORE-771).
 * `?view=detail` opens the detail directly. Audio never leaves the phone; this view measures sound, it does not diagnose apnea.
 */
const HOLD_MS = 1200;
const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const mode = ref<"record" | "detail">(route.query.view === "detail" ? "detail" : "record");
const seconds = ref(0);
const running = ref(false);
const holding = ref(false);
const blockAt = ref<number | null>(null);
let ticker: ReturnType<typeof setInterval> | undefined;
let holdTimer: ReturnType<typeof setTimeout> | undefined;

const pad = (n: number): string => String(n).padStart(2, "0");
const elapsedText = computed(() => {
  const h = Math.floor(seconds.value / 3600);
  const m = Math.floor((seconds.value % 3600) / 60);
  return `${pad(h)}:${pad(m)}:${pad(seconds.value % 60)}`;
});
const arc = computed(() => NIGHT_SAMPLE.calmPct);
const ticks = ["23:00", "01:00", "03:00", "05:00", "06:40"];
const blockText = computed(() =>
  blockAt.value === null
    ? t("patientNight.tapBar")
    : `${clockAt(blockAt.value)} · ${t(`patientNight.level.${NIGHT_SAMPLE.blocks[blockAt.value]}`)}`,
);

function startTimer(): void {
  stopTimer();
  seconds.value = 0;
  running.value = true;
  ticker = setInterval(() => {
    seconds.value += 1;
  }, 1000);
}

function stopTimer(): void {
  if (ticker !== undefined) clearInterval(ticker);
  ticker = undefined;
  running.value = false;
}

function holdStart(): void {
  holding.value = true;
  holdTimer = setTimeout(finish, HOLD_MS);
}

function holdEnd(): void {
  holding.value = false;
  if (holdTimer !== undefined) clearTimeout(holdTimer);
  holdTimer = undefined;
}

function finish(): void {
  holdEnd();
  stopTimer();
  mode.value = "detail";
}

function cancel(): void {
  holdEnd();
  stopTimer();
  void router.push("/p");
}

function again(): void {
  mode.value = "record";
  startTimer();
}

onMounted(() => {
  if (mode.value === "record") startTimer();
});
onBeforeUnmount(() => {
  stopTimer();
  holdEnd();
});
</script>

<style scoped>
.patient-night { display: flex; flex-direction: column; gap: 16px; padding: 16px 16px 112px; color: var(--pk-ink); }
.patient-night__title { margin: 0; font-size: 32px; letter-spacing: -0.9px; line-height: 1.1; }
.patient-night h2 { margin: 0; font-size: 16px; }
.patient-night__record { display: flex; flex-direction: column; align-items: center; gap: 24px; padding: 32px 24px; text-align: center; }
.patient-night__status { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; flex-wrap: wrap; justify-content: center; }
.patient-night__dot { width: 12px; height: 12px; border-radius: 50%; background: var(--pk-pri); animation: patient-night-pulse 1.6s ease-in-out infinite; }
.patient-night__dot--idle { animation: none; opacity: 0.4; }
.patient-night__elapsed { margin: 0; font-size: 48px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -1px; }
.patient-night__note { margin: 0; font-size: 14px; color: var(--pk-sub); max-width: 280px; }
.patient-night__actions { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 16px; }
.patient-night__hold {
  position: relative; width: 96px; height: 96px; border: 0; border-radius: 50%; background: var(--pk-soft); color: var(--pk-pri);
  font-size: 12px; font-weight: 700; touch-action: none; user-select: none; overflow: hidden; transition: scale 0.3s var(--pk-out);
}
.patient-night__hold::after { content: ""; position: absolute; inset: 0; background: var(--pk-pri); opacity: 0.25; transform: scaleY(0); transform-origin: bottom; }
.patient-night__hold--on { scale: 0.94; }
.patient-night__hold--on::after { animation: patient-night-fill 1.2s linear forwards; }
.patient-night__hold-label { position: relative; z-index: 1; padding: 0 8px; }
.patient-night__card { display: flex; flex-direction: column; gap: 16px; padding: 20px; }
.patient-night__head { display: flex; justify-content: flex-end; }
.patient-night__ring-wrap { position: relative; align-self: center; width: 160px; height: 160px; }
.patient-night__arc { animation: patient-night-draw 1.4s var(--pk-out) both; }
.patient-night__ring-text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.patient-night__ring-text strong { font-size: 40px; line-height: 1; letter-spacing: -1px; }
.patient-night__ring-text span { font-size: 12px; color: var(--pk-sub); margin-top: 4px; }
.patient-night__row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.patient-night__hint { font-size: 12px; color: var(--pk-sub); }
.patient-night__timeline { display: flex; align-items: flex-end; gap: 2px; height: 100px; }
.patient-night__block { flex: 1; min-width: 4px; border: 0; padding: 0; border-radius: 4px; transition: opacity 0.2s; }
.patient-night__block--calm { background: var(--pk-pri); }
.patient-night__block--soft { background: #e8a93c; }
.patient-night__block--loud { background: #e0662a; }
.patient-night__block--dim { opacity: 0.35; }
.patient-night__axis { display: flex; justify-content: space-between; font-size: 12px; color: var(--pk-sub); }
.patient-night__moments { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.patient-night__moment { display: flex; align-items: center; gap: 12px; font-size: 14px; }
.patient-night__play { width: 32px; height: 32px; border-radius: 50%; background: var(--pk-soft); color: var(--pk-pri); display: inline-flex; align-items: center; justify-content: center; }
.patient-night__disclaimer { margin: 0; font-size: 12px; color: var(--pk-sub); text-align: center; }
@keyframes patient-night-pulse { 50% { transform: scale(1.4); opacity: 0.5; } }
@keyframes patient-night-fill { to { transform: scaleY(1); } }
@keyframes patient-night-draw { from { stroke-dasharray: 0 100; } }
@media (prefers-reduced-motion: reduce) {
  .patient-night__dot, .patient-night__arc, .patient-night__hold--on::after { animation: none; }
  .patient-night__hold--on::after { transform: scaleY(1); }
  .patient-night__hold { transition: none; }
}
</style>
