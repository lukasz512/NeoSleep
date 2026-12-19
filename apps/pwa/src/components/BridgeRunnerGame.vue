<template>
  <div class="bridge-game" data-testid="bridge-game">
    <button
      ref="stageRef"
      type="button"
      class="bridge-game__stage"
      :class="{ 'bridge-game__stage--over': state.status === 'over' }"
      :aria-label="t('app.errorPage.game.label')"
      @keydown="onKey"
      @pointerdown.prevent="onPress"
      @click.prevent
    >
      <svg class="bridge-game__svg" viewBox="0 0 600 180" aria-hidden="true" focusable="false">
        <g class="bridge-game__stars">
          <circle v-for="s in STARS" :key="s.x" :cx="s.x" :cy="s.y" r="1.6" />
        </g>
        <g class="bridge-game__bridge">
          <rect v-for="seg in segments" :key="seg.x" :x="seg.x" :y="GROUND" :width="seg.width" height="10" rx="3" />
        </g>
        <g :transform="`translate(${PLAYER_X} ${GROUND - 18 - state.height})`" :class="{ 'bridge-game__hero--fall': state.status === 'over' }">
          <circle class="bridge-game__body" r="16" />
          <circle class="bridge-game__eye" cx="-5.5" cy="-2" r="1.9" />
          <circle class="bridge-game__eye" cx="5.5" cy="-2" r="1.9" />
          <path v-if="state.status !== 'over'" class="bridge-game__mouth" d="M-6 4q6 6 12 0" />
          <path v-else class="bridge-game__mouth" d="M-4 8q4-4 8 0" />
        </g>
      </svg>
      <span class="bridge-game__score" data-testid="bridge-score">{{ t("app.errorPage.game.score", { n: state.score }) }}</span>
      <span v-if="state.status === 'idle'" class="bridge-game__overlay" data-testid="bridge-hint">{{ t("app.errorPage.game.hint") }}</span>
      <span v-else-if="state.status === 'over'" class="bridge-game__overlay" data-testid="bridge-over">
        {{ t("app.errorPage.game.over", { n: state.score }) }}
        <strong>{{ t("app.errorPage.game.tryAgain") }}</strong>
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { createRunnerState, press, step, PLAYER_X, type RunnerState } from "../game/bridgeRunner";

/** CORE-568: the 404 jump game. Starts only on an explicit press, never by itself. */
const { t } = useI18n();
const GROUND = 140;
const VIEW_WIDTH = 600;
const STARS = [
  { x: 40, y: 24 },
  { x: 150, y: 56 },
  { x: 260, y: 20 },
  { x: 390, y: 48 },
  { x: 480, y: 18 },
  { x: 560, y: 60 },
];

const state = ref<RunnerState>(createRunnerState());
const stageRef = ref<HTMLButtonElement | null>(null);
let frame = 0;
let last = 0;
let overAt = 0;
/** After a fall, presses are ignored briefly so a double tap never skips the score. */
const RESTART_COOLDOWN_MS = 400;

/** Bridge planks between the gaps, in screen coordinates. */
const segments = computed(() => {
  const d = state.value.distance;
  const out: { x: number; width: number }[] = [];
  let cursor = 0;
  for (const g of state.value.gaps) {
    const from = g.start - d;
    const to = from + g.width;
    if (to < 0 || from > VIEW_WIDTH) continue;
    if (from > cursor) out.push({ x: cursor, width: from - cursor });
    cursor = Math.max(cursor, to);
  }
  if (cursor < VIEW_WIDTH) out.push({ x: cursor, width: VIEW_WIDTH - cursor });
  return out;
});

function loop(now: number) {
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  state.value = step(state.value, dt);
  if (state.value.status === "running") {
    frame = requestAnimationFrame(loop);
  } else {
    frame = 0;
    if (state.value.status === "over") overAt = performance.now();
  }
}

function onPress() {
  const wasRunning = state.value.status === "running";
  if (state.value.status === "over" && performance.now() - overAt < RESTART_COOLDOWN_MS) return;
  state.value = press(state.value);
  if (!wasRunning && state.value.status === "running" && !frame) {
    last = 0;
    frame = requestAnimationFrame(loop);
  }
}

function onKey(e: KeyboardEvent) {
  if (e.repeat) return;
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "Enter") {
    e.preventDefault();
    onPress();
  }
}

onMounted(() => stageRef.value?.focus({ preventScroll: true }));
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  frame = 0;
});
</script>

<style scoped>
.bridge-game {
  width: 100%;
  max-width: 480px;
}
.bridge-game__stage {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 1px solid rgba(var(--v-theme-primary), 0.28);
  border-radius: 20px;
  background: rgba(var(--v-theme-primary), 0.08);
  color: rgb(var(--v-theme-primary));
  cursor: pointer;
  overflow: hidden;
  touch-action: manipulation;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.bridge-game__stage:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.bridge-game__svg {
  display: block;
  width: 100%;
  height: auto;
}
.bridge-game__stars circle {
  fill: currentColor;
  opacity: 0.4;
}
.bridge-game__bridge rect {
  fill: currentColor;
  opacity: 0.75;
}
.bridge-game__body {
  fill: rgb(var(--v-theme-surface));
  stroke: currentColor;
  stroke-width: 3;
}
.bridge-game__eye {
  fill: currentColor;
}
.bridge-game__mouth {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
}
.bridge-game__score {
  position: absolute;
  top: 8px;
  right: 14px;
  font-size: 0.8125rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.bridge-game__overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 16px;
  font-size: 0.9375rem;
  text-align: center;
  color: rgb(var(--v-theme-on-surface));
}
.bridge-game__overlay strong {
  color: rgb(var(--v-theme-primary));
}
.bridge-game__stage--over .bridge-game__overlay {
  background: rgba(var(--v-theme-surface), 0.7);
}
@media (prefers-reduced-motion: reduce) {
  .bridge-game__hero--fall {
    transition: none;
  }
}
</style>
