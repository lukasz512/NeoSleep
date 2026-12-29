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
      <div class="patient-night__seg" role="group" :aria-label="t('patientNight.viewsAria')" data-testid="patient-night-views">
        <button
          v-for="v in VIEWS"
          :key="v"
          type="button"
          :aria-pressed="panel === v"
          :data-testid="`patient-night-view-${v}`"
          @click="panel = v"
        >
          {{ t(`patientNight.view.${v}`) }}
        </button>
      </div>

      <template v-if="panel === 'night'">
      <div class="patient-night__chips" data-testid="patient-night-chips">
        <button
          v-for="n in days"
          :key="n.index"
          type="button"
          class="patient-night__chip"
          :aria-pressed="sel === n.index"
          :aria-label="t('patientNight.nightAria', { date: dateLong(n.date) })"
          data-testid="patient-night-chip"
          @click="pick(n.index)"
        >
          <span>{{ weekday(n.date) }}</span>
          <b>{{ n.date.getUTCDate() }}</b>
          <i :class="`patient-night__dot-${n.dot}`" aria-hidden="true"></i>
        </button>
      </div>
      <section class="patient-night__card pk-card pk-card--enter" data-testid="patient-night-detail">
        <div class="patient-night__head">
          <PatientDemoChip v-if="NIGHT_IS_SAMPLE" />
        </div>
        <div class="patient-night__ring-wrap">
          <svg viewBox="0 0 120 120" width="160" height="160" role="img" :aria-label="t('patientNight.ringAria', { pct: day.calmPct })" data-testid="patient-night-ring">
            <circle cx="60" cy="60" r="50" fill="none" stroke="var(--pk-soft)" stroke-width="12" />
            <circle
              :key="sel"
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
            <strong data-testid="patient-night-calm">{{ day.calmPct }}%</strong>
            <span>{{ t("patientNight.calmLabel") }}</span>
          </div>
        </div>

        <div class="patient-night__row">
          <h2>{{ t("patientNight.momentToMoment") }}</h2>
          <span class="patient-night__hint" data-testid="patient-night-block-text">{{ blockText }}</span>
        </div>
        <div class="patient-night__timeline" data-testid="patient-night-timeline">
          <button
            v-for="(level, i) in day.blocks"
            :key="i"
            type="button"
            class="patient-night__block"
            :class="[`patient-night__block--${level}`, { 'patient-night__block--dim': blockAt !== null && blockAt !== i }]"
            :style="{ height: `${day.heights[i]}px` }"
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

      </template>

      <section v-else-if="panel === 'week'" class="patient-night__card pk-card pk-card--enter" data-testid="patient-night-week">
        <div class="patient-night__row">
          <h2>{{ t("patientNight.weekTitle") }}</h2>
          <PatientDemoChip v-if="NIGHT_IS_SAMPLE" />
        </div>
        <div class="patient-night__week">
          <button
            v-for="n in weekDays"
            :key="n.index"
            type="button"
            class="patient-night__wbar"
            :aria-pressed="sel === n.index"
            :aria-label="t('patientNight.weekBarAria', { date: dateLong(n.date), pct: n.calmPct })"
            data-testid="patient-night-week-bar"
            @click="pick(n.index)"
          >
            <span class="patient-night__wfill" :style="{ height: `${n.calmPct}%` }"></span>
            <small>{{ weekday(n.date) }}</small>
          </button>
        </div>
        <p class="patient-night__hint" data-testid="patient-night-week-text">{{ t("patientNight.weekDetail", { date: dateLong(day.date), pct: day.calmPct }) }}</p>
      </section>

      <section v-else class="patient-night__card pk-card pk-card--enter" data-testid="patient-night-compare">
        <div class="patient-night__row">
          <h2>{{ t("patientNight.compareTitle") }}</h2>
          <PatientDemoChip v-if="NIGHT_IS_SAMPLE" />
        </div>
        <div class="patient-night__cmp-top">
          <span><strong>{{ COMPARE_SAMPLE.beforeCalm }}%</strong><small>{{ t("patientNight.before") }}</small></span>
          <span><strong data-testid="patient-night-compare-now">{{ COMPARE_SAMPLE.nowCalm }}%</strong><small>{{ t("patientNight.now") }}</small></span>
        </div>
        <div v-for="d in COMPARE_SAMPLE.deltas" :key="d.key" class="patient-night__delta" data-testid="patient-night-delta">
          <div class="patient-night__row">
            <b>{{ t(`patientNight.delta.${d.key}`) }}</b>
            <span class="patient-night__hint">{{ t(`patientNight.delta.${d.key}Text`) }}</span>
          </div>
          <div class="patient-night__track"><span class="patient-night__track-before" :style="{ width: `${d.before}%` }"></span></div>
          <div class="patient-night__track"><span class="patient-night__track-now" :style="{ width: `${d.now}%` }"></span></div>
        </div>
      </section>

      <section class="patient-night__card pk-card pk-card--enter" data-testid="patient-night-apnea">
        <span class="patient-night__hint">{{ t("patientNight.apneaTitle") }}</span>
        <p class="patient-night__apnea"><strong>24</strong> {{ t("patientNight.apneaUnit") }}</p>
        <span class="patient-night__hint">{{ t("patientNight.apneaNote") }}</span>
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
import { COMPARE_SAMPLE, NIGHT_IS_SAMPLE, NIGHT_LAST, NIGHT_ROUGH, NIGHT_SAMPLE, clockAt, nightDay } from "../patient/nightSample";

/**
 * Patient "Grabar mi noche": a demo recorder and the night detail, one view with two sub-states (CORE-771).
 * `?view=detail` opens the detail directly. Audio never leaves the phone; this view measures sound, it does not diagnose apnea.
 */
const HOLD_MS = 1200;
const VIEWS = ["night", "week", "compare"] as const;
const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();

const mode = ref<"record" | "detail">(route.query.view === "detail" ? "detail" : "record");
const seconds = ref(0);
const running = ref(false);
const holding = ref(false);
const blockAt = ref<number | null>(null);
const panel = ref<(typeof VIEWS)[number]>("night");
const sel = ref(NIGHT_LAST);
const days = NIGHT_ROUGH.map((_, i) => nightDay(i));
const weekDays = days.slice(-7);
const day = computed(() => days[sel.value]);
const dateLocale = computed(() => (locale.value === "mx" ? "es-MX" : locale.value));
const weekday = (d: Date): string => new Intl.DateTimeFormat(dateLocale.value, { weekday: "short", timeZone: "UTC" }).format(d);
const dateLong = (d: Date): string => new Intl.DateTimeFormat(dateLocale.value, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(d);
function pick(i: number): void {
  sel.value = i;
  blockAt.value = null;
}
let ticker: ReturnType<typeof setInterval> | undefined;
let holdTimer: ReturnType<typeof setTimeout> | undefined;

const pad = (n: number): string => String(n).padStart(2, "0");
const elapsedText = computed(() => {
  const h = Math.floor(seconds.value / 3600);
  const m = Math.floor((seconds.value % 3600) / 60);
  return `${pad(h)}:${pad(m)}:${pad(seconds.value % 60)}`;
});
const arc = computed(() => day.value.calmPct);
const ticks = ["23:00", "01:00", "03:00", "05:00", "06:40"];
const blockText = computed(() =>
  blockAt.value === null
    ? t("patientNight.tapBar")
    : `${clockAt(blockAt.value)} · ${t(`patientNight.level.${day.value.blocks[blockAt.value]}`)}`,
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
.patient-night__seg { display: flex; gap: 4px; padding: 4px; border-radius: 16px; background: var(--pk-soft); }
.patient-night__seg button { flex: 1; min-height: 44px; border: 0; border-radius: 12px; background: transparent; color: var(--pk-ink); font: inherit; font-size: 14px; font-weight: 600; transition: background-color 0.25s, color 0.25s; }
.patient-night__seg button[aria-pressed="true"] { background: var(--pk-pri); color: var(--pk-onpri); }
.patient-night__chips { display: flex; gap: 8px; overflow-x: auto; padding: 4px 0; scroll-snap-type: x proximity; touch-action: pan-x; }
.patient-night__chip { flex: none; width: 52px; height: 68px; border: 0; border-radius: 16px; background: var(--pk-glass); color: var(--pk-ink); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; scroll-snap-align: start; font: inherit; transition: background-color 0.25s, color 0.25s; }
.patient-night__chip span { font-size: 12px; }
.patient-night__chip b { font-size: 20px; }
.patient-night__chip[aria-pressed="true"] { background: var(--pk-pri); color: var(--pk-onpri); }
.patient-night__chip i { width: 8px; height: 8px; border-radius: 50%; }
.patient-night__dot-calm { background: #2bb3a3; }
.patient-night__dot-soft { background: #e8a93c; }
.patient-night__dot-loud { background: #e0662a; }
.patient-night__week { display: flex; align-items: flex-end; gap: 8px; height: 140px; }
.patient-night__wbar { flex: 1; height: 100%; border: 0; padding: 0; background: transparent; color: var(--pk-sub); display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch; gap: 4px; font: inherit; }
.patient-night__wfill { display: block; border-radius: 8px; background: var(--pk-soft); transition: height 0.6s var(--pk-out), background-color 0.25s; }
.patient-night__wbar[aria-pressed="true"] .patient-night__wfill { background: var(--pk-pri); }
.patient-night__wbar small { font-size: 12px; text-align: center; }
.patient-night__cmp-top { display: flex; justify-content: space-around; text-align: center; }
.patient-night__cmp-top span { display: flex; flex-direction: column; gap: 4px; }
.patient-night__cmp-top strong { font-size: 40px; line-height: 1; letter-spacing: -1px; }
.patient-night__cmp-top small { font-size: 12px; color: var(--pk-sub); }
.patient-night__delta { display: flex; flex-direction: column; gap: 8px; }
.patient-night__track { height: 8px; border-radius: 4px; background: var(--pk-soft); overflow: hidden; }
.patient-night__track span { display: block; height: 100%; border-radius: 4px; animation: patient-night-grow 0.9s var(--pk-out) both; transform-origin: left; }
.patient-night__track-before { background: #e8a93c; }
.patient-night__track-now { background: var(--pk-pri); }
.patient-night__apnea { margin: 0; font-size: 16px; }
.patient-night__apnea strong { font-size: 32px; }
@keyframes patient-night-grow { from { transform: scaleX(0); } }
@keyframes patient-night-pulse { 50% { transform: scale(1.4); opacity: 0.5; } }
@keyframes patient-night-fill { to { transform: scaleY(1); } }
@keyframes patient-night-draw { from { stroke-dasharray: 0 100; } }
@media (prefers-reduced-motion: reduce) {
  .patient-night__dot, .patient-night__arc, .patient-night__track span, .patient-night__hold--on::after { animation: none; }
  .patient-night__wfill, .patient-night__seg button, .patient-night__chip { transition: none; }
  .patient-night__hold--on::after { transform: scaleY(1); }
  .patient-night__hold { transition: none; }
}
</style>
