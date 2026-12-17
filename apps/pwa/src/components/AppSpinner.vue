<template>
  <svg
    class="app-spinner"
    :class="color === 'currentColor' ? undefined : `text-${color}`"
    :style="{ width: `${px}px`, height: `${px}px` }"
    viewBox="0 0 44 44"
    role="progressbar"
  >
    <circle class="app-spinner__arc" cx="22" cy="22" :r="radius" :stroke-width="stroke" :stroke-dasharray="dash(0.42)" />
    <circle class="app-spinner__arc app-spinner__arc--back" cx="22" cy="22" :r="radius" :stroke-width="stroke" :stroke-dasharray="dash(0.3)" transform="rotate(180 22 22)" />
  </svg>
</template>

<script setup lang="ts">
/**
 * Every loading indicator in the app renders through here — AppLoadingState's
 * full-page spinner, AppEntityList's load-more spinner and every AppButton's
 * in-flight state. CORE-545: a two-arc ring (the shape of the brand mark),
 * drawn in the theme color so every tenant gets its own.
 */
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    size?: string | number;
    width?: string | number;
    color?: string;
  }>(),
  {
    size: 24,
    width: 2,
    color: "primary",
  },
);

const px = computed(() => Number(props.size));
/** `width` is in screen pixels; the viewBox is 44 units wide. */
const stroke = computed(() => (Number(props.width) * 44) / px.value);
const radius = computed(() => (44 - stroke.value) / 2);
const dash = (share: number) => {
  const length = 2 * Math.PI * radius.value;
  return `${length * share} ${length * (1 - share)}`;
};
</script>

<style scoped>
.app-spinner {
  flex: none;
  animation: app-spinner-turn 1.1s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite;
}

.app-spinner__arc {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
}

.app-spinner__arc--back {
  opacity: 0.4;
}

@keyframes app-spinner-turn {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-spinner {
    animation: none;
  }
}
</style>
