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
        top: `${anchorTop + (refreshing ? 36 : travel) / 2 - 18}px`,
        opacity: Math.min(progress * 1.6, 1),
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
/** CORE-761: the ring that fills while a list is pulled down; spins while it reloads. */
defineProps<{
  progress: number;
  travel: number;
  refreshing: boolean;
  anchorTop: number;
}>();
const CIRCUMFERENCE = 2 * Math.PI * 14;
</script>

<style scoped>
.pull-ring {
  position: fixed;
  left: 50%;
  margin-left: -18px;
  z-index: 1004;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.18);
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
