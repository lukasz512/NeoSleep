<template>
  <Teleport to="body">
    <div
      v-if="progress > 0 || refreshing"
      class="pull-ring"
      :class="{
        'pull-ring--spin': refreshing,
        'pull-ring--ready': progress >= 1,
      }"
      :style="{
        top: `${anchorTop + RING_TOP}px`,
        opacity: refreshing ? 1 : appear,
        transform: `scale(${refreshing ? 1 : 0.35 + 0.65 * appear})`,
      }"
      role="status"
      :aria-label="$t('common.refreshing')"
      data-testid="pull-refresh-ring"
    >
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <circle class="pull-ring__track" cx="18" cy="18" r="14" />
        <circle
          class="pull-ring__fill"
          cx="18"
          cy="18"
          r="14"
          :stroke-dasharray="CIRCUMFERENCE"
          :stroke-dashoffset="
            refreshing ? CIRCUMFERENCE * 0.72 : CIRCUMFERENCE * (1 - progress)
          "
        />
      </svg>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from "vue";

/**
 * CORE-761: the ring that fills while a list is pulled down; spins while it reloads.
 * It stays at one fixed spot in the gap above the sheet; the sheet slides down
 * and uncovers it, so it fades/scales in as the gap opens.
 */
const props = defineProps<{
  progress: number;
  travel: number;
  refreshing: boolean;
  anchorTop: number;
}>();
const CIRCUMFERENCE = 2 * Math.PI * 14;
const RING_TOP = 18; // centred in the 72 px maximum gap
const appear = computed(() =>
  Math.min(Math.max((props.travel - 12) / 30, 0), 1),
);
</script>

<style scoped>
.pull-ring {
  position: fixed;
  left: 50%;
  margin-left: -18px;
  z-index: 1; /* behind the sheet (z-index 2 while pulling): the sheet uncovers the ring */
  width: 36px;
  height: 36px;
  border-radius: 50%;
  /* Glass: translucent body, blur, bright rim and a soft drop shadow for depth. */
  background: radial-gradient(
    circle at 30% 25%,
    rgb(255 255 255 / 0.55),
    rgb(255 255 255 / 0.12) 70%
  );
  -webkit-backdrop-filter: blur(10px) saturate(1.6);
  backdrop-filter: blur(10px) saturate(1.6);
  box-shadow:
    inset 0 2px 2px rgb(255 255 255 / 0.85),
    inset 0 -3px 5px rgb(0 0 0 / 0.14),
    0 1px 0 rgb(255 255 255 / 0.6),
    0 6px 14px rgb(0 0 0 / 0.2);
  pointer-events: none;
  display: grid;
  place-items: center;
}
.pull-ring svg {
  transform: rotate(-90deg);
}
.pull-ring__track {
  fill: none;
  stroke: rgb(var(--v-theme-on-surface) / 0.12);
  stroke-width: 3;
}
.pull-ring__fill {
  fill: none;
  stroke: rgb(var(--v-theme-primary));
  stroke-width: 3;
  stroke-linecap: round;
}
.pull-ring--spin svg {
  animation: pull-ring-spin 0.8s linear infinite;
}
@keyframes pull-ring-spin {
  to {
    transform: rotate(270deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .pull-ring--spin svg {
    animation: none;
  }
}
</style>
