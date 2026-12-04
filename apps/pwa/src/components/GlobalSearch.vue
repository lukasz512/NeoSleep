<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import AppIcon from "./AppIcon.vue";
import GlobalSearchPalette from "./GlobalSearchPalette.vue";
import { useSearchShortcut } from "../composables/useSearchShortcut";
import { useSearchHint } from "../composables/useSearchHint";
import { canUseAi } from "../composables/canUseAi";
import { useAuthStore } from "../stores/auth";

const { t } = useI18n();
const open = ref(false);
const trigger = ref<HTMLButtonElement | null>(null);

const auth = useAuthStore();

// CORE-351: the 2 s intro and the idle breath tell the user there is AI under the magnifier.
const { state: hint } = useSearchHint({
  userId: () => auth.user?.id,
  reducedMotion: () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
  paused: () => open.value || !canUseAi(auth.user?.role),
});
const hintClass = computed(() => (hint.value === "idle" ? null : `gs-trigger--${hint.value}`));

function setOpen(value: boolean): void {
  open.value = value;
  if (!value) void nextTick(() => trigger.value?.focus());
}

useSearchShortcut({
  toggle: () => setOpen(!open.value),
  open: () => setOpen(true),
});
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="gs-trigger"
    :class="hintClass"
    data-testid="gs-trigger"
    aria-haspopup="dialog"
    :aria-expanded="open ? 'true' : 'false'"
    :aria-label="t('search.trigger')"
    @click="setOpen(true)"
  >
    <AppIcon name="search" class="gs-trigger-icon" aria-hidden="true" />
    <AppIcon name="nav-ai" class="gs-trigger-spark" aria-hidden="true" />
  </button>
  <GlobalSearchPalette :open="open" @update:open="setOpen" />
</template>

<style scoped>
.gs-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.gs-trigger:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.gs-trigger {
  position: relative;
}
.gs-trigger-spark {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 14px;
  height: 14px;
  color: rgb(var(--v-theme-primary));
  opacity: 0;
  transform: scale(0.4) rotate(-30deg);
  pointer-events: none;
}
.gs-trigger::before {
  content: "";
  position: absolute;
  inset: 2px;
  border-radius: 12px;
  background: conic-gradient(from 0deg, rgb(var(--v-theme-primary) / 0.55), rgb(var(--v-theme-secondary, var(--v-theme-primary)) / 0.15), rgb(var(--v-theme-primary) / 0.55));
  opacity: 0;
  pointer-events: none;
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px));
}
.gs-trigger--intro::before {
  animation: gs-ring 2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gs-trigger--intro .gs-trigger-spark {
  animation: gs-spark 2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.gs-trigger--breath .gs-trigger-spark {
  animation: gs-spark 1.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes gs-ring {
  0% { opacity: 0; transform: rotate(0deg) scale(0.85); }
  25% { opacity: 1; }
  80% { opacity: 0.8; }
  100% { opacity: 0; transform: rotate(180deg) scale(1.05); }
}
@keyframes gs-spark {
  0% { opacity: 0; transform: scale(0.4) rotate(-30deg); }
  30% { opacity: 1; transform: scale(1) rotate(0deg); }
  75% { opacity: 1; transform: scale(1) rotate(0deg); }
  100% { opacity: 0; transform: scale(0.8) rotate(10deg); }
}
@media (prefers-reduced-motion: reduce) {
  .gs-trigger::before,
  .gs-trigger-spark {
    animation: none !important;
  }
}
</style>
