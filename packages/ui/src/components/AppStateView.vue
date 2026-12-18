<template>
  <div class="app-state-view" role="status" aria-live="polite">
    <div v-if="mascot" class="app-state-view__mascot">
      <AppMascot :scene="mascot" :size="mascotSize" />
    </div>
    <div v-else-if="$slots.icon" class="app-state-view__icon">
      <slot name="icon" />
    </div>
    <p class="app-state-view__title">{{ title }}</p>
    <p v-if="subtitle" class="app-state-view__subtitle">{{ subtitle }}</p>
    <div v-if="$slots.cta" class="app-state-view__cta">
      <slot name="cta" />
    </div>
  </div>
</template>

<script setup lang="ts">
import AppMascot, { type MascotScene } from "./AppMascot.vue";

// Shared shell for full-page "nothing to show" states — not found, load
// error, empty list — driven entirely by the icon/cta slots and title/
// subtitle props a caller passes in, so every one of those screens gets the
// same entrance (one fade, CORE-566) for free instead of hand-building it per
// screen. Icon/CTA are slots, not props,
// so this package never needs to know about a consuming app's own icon set
// or button component — see AppEmptyState.vue / AppErrorState.vue /
// ItemDetailLayout.vue in apps/pwa for how they wire AppIcon/AppButton in.
//
// A decorative orb background (blurred primary-tinted blobs drifting toward
// the pointer, via useMagneticPointer — see AuthView's login orbs) was tried
// here and pulled per feedback: too visible/green even at low opacity behind
// a small in-page panel. Revisit with a much lighter treatment if wanted.
withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
    /** CORE-567: the round smiling character scene; replaces the icon slot when set. */
    mascot?: MascotScene;
    mascotSize?: "big" | "mini";
  }>(),
  { subtitle: undefined, mascot: undefined, mascotSize: "big" },
);
</script>

<style scoped>
.app-state-view {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px 24px;
  text-align: center;
  animation: app-state-view-in var(--menu-dur-in, 420ms) var(--menu-ease-out, cubic-bezier(0.22, 1, 0.36, 1)) both;
}

.app-state-view__icon {
  width: clamp(96px, 10vw, 120px);
  height: clamp(96px, 10vw, 120px);
  margin-bottom: 20px;
  opacity: 0.55;
  color: rgb(var(--v-theme-on-surface));
}

.app-state-view__mascot {
  width: 100%;
  margin-bottom: 12px;
}

.app-state-view__icon :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

.app-state-view__title {
  margin: 0 0 8px;
  font-size: clamp(1.125rem, 2vw, 1.25rem);
  font-weight: 500;
  color: rgba(var(--v-theme-on-surface), var(--v-high-emphasis-opacity));
}

.app-state-view__subtitle {
  margin: 0 0 24px;
  font-size: 0.9375rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  max-width: 360px;
}

/* Opacity only, so it is also the reduced-motion variant. */
@keyframes app-state-view-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
