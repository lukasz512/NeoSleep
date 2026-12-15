<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import GlobalSearchPalette from "./GlobalSearchPalette.vue";
import { useSearchShortcut } from "../composables/useSearchShortcut";
import { useSearchHint } from "../composables/useSearchHint";
import { canUseAi } from "../composables/canUseAi";
import { canUseInbox, useDocumentInbox } from "../composables/useDocumentInbox";
import { useAuthStore } from "../stores/auth";
import { useNotifications } from "../composables/useNotifications";
import { useRouter } from "vue-router";

const { t } = useI18n();
const open = ref(false);
const trigger = ref<HTMLButtonElement | null>(null);

const auth = useAuthStore();

// CORE-351 / NEO-309: one 3.2 s sparkle after login (once the orbs are gone) tells the user there is AI under the magnifier.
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

// CORE-512: a file dropped anywhere in the app goes to the document inbox and a toast links to it;
// assigning it to a patient happens there, not in the search. Only files trigger it (text and links
// dragged inside the page are left alone) and only for roles with access.
const inbox = useDocumentInbox();
const notifications = useNotifications();
const router = useRouter();
const dragging = ref(false);
const carriesFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes("Files");
function onDragOver(e: DragEvent): void {
  if (!canUseInbox(auth.user?.role) || !carriesFiles(e)) return;
  e.preventDefault();
  dragging.value = true;
}
function onDragLeave(e: DragEvent): void {
  if (e.relatedTarget === null) dragging.value = false;
}
function onDrop(e: DragEvent): void {
  dragging.value = false;
  if (!canUseInbox(auth.user?.role) || !carriesFiles(e)) return;
  e.preventDefault();
  void stageDropped(e.dataTransfer);
}
async function stageDropped(data: DataTransfer | null): Promise<void> {
  const stored = await inbox.stageFromDrop(data);
  if (inbox.rejected.value) {
    notifications.show(t(`search.inbox.rejected.${inbox.rejected.value}`), "error", "search.inbox.rejected");
    return;
  }
  if (inbox.failed.value && stored === 0) {
    notifications.show(t("search.inbox.error"), "error", "search.inbox.error");
    return;
  }
  if (stored > 0) {
    notifications.show(t("search.inbox.added"), "success", "search.inbox.added", {
      action: { labelKey: "search.inbox.open", run: () => void router.push({ name: "inbox" }) },
    });
  }
}
onMounted(() => {
  window.addEventListener("dragover", onDragOver);
  window.addEventListener("dragleave", onDragLeave);
  window.addEventListener("drop", onDrop);
});
onBeforeUnmount(() => {
  window.removeEventListener("dragover", onDragOver);
  window.removeEventListener("dragleave", onDragLeave);
  window.removeEventListener("drop", onDrop);
});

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
    <svg class="gs-trigger-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
      <circle class="gs-lens" cx="10.5" cy="10.5" r="6.5" />
      <path class="gs-handle" d="M15.5 15.5 21 21" />
    </svg>
    <span class="gs-trigger-spark" aria-hidden="true" />
    <span class="gs-trigger-mini gs-trigger-mini--a" aria-hidden="true" />
    <span class="gs-trigger-mini gs-trigger-mini--b" aria-hidden="true" />
  </button>
  <GlobalSearchPalette :open="open" @update:open="setOpen" />
  <Teleport to="body">
    <div v-if="dragging" class="gs-dropzone" data-testid="gs-dropzone" aria-hidden="true">{{ t("search.inbox.drop") }}</div>
  </Teleport>
</template>

<style scoped>
.gs-dropzone {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 3px dashed rgb(var(--v-theme-primary));
  background: rgb(var(--v-theme-surface) / 0.85);
  color: rgb(var(--v-theme-on-surface));
  font-size: 20px;
  pointer-events: none;
}
.gs-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.gs-trigger {
  position: relative;
}
.gs-trigger-icon {
  width: 24px;
  height: 24px;
}
.gs-lens,
.gs-handle {
  transition: opacity 600ms ease;
}
@property --gs-ta {
  syntax: "<angle>";
  inherits: false;
  initial-value: 0deg;
}
.gs-trigger-spark {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  background: conic-gradient(from var(--gs-ta), #36c9ff, #6a7dff, #b66cff, #36c9ff);
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2C12.6 7.5 16.5 11.4 22 12 16.5 12.6 12.6 16.5 12 22 11.4 16.5 7.5 12.6 2 12 7.5 11.4 11.4 7.5 12 2Z'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2C12.6 7.5 16.5 11.4 22 12 16.5 12.6 12.6 16.5 12 22 11.4 16.5 7.5 12.6 2 12 7.5 11.4 11.4 7.5 12 2Z'/%3E%3C/svg%3E") center / contain no-repeat;
  opacity: 0;
  transform: scale(0.3) rotate(-40deg);
  pointer-events: none;
}
.gs-trigger-mini {
  position: absolute;
  width: 8px;
  height: 8px;
  background: #b66cff;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2C12.6 7.5 16.5 11.4 22 12 16.5 12.6 12.6 16.5 12 22 11.4 16.5 7.5 12.6 2 12 7.5 11.4 11.4 7.5 12 2Z'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2C12.6 7.5 16.5 11.4 22 12 16.5 12.6 12.6 16.5 12 22 11.4 16.5 7.5 12.6 2 12 7.5 11.4 11.4 7.5 12 2Z'/%3E%3C/svg%3E") center / contain no-repeat;
  opacity: 0;
  pointer-events: none;
}
.gs-trigger-mini--a { top: 4px; right: 4px; }
.gs-trigger-mini--b { bottom: 6px; left: 5px; background: #36c9ff; }
.gs-trigger--intro .gs-lens,
.gs-trigger--intro .gs-handle {
  animation: gs-dissolve 3200ms cubic-bezier(0.37, 0, 0.63, 1) both;
}
.gs-trigger--intro .gs-trigger-spark {
  animation:
    gs-bloom 3200ms cubic-bezier(0.37, 0, 0.63, 1) both,
    gs-ta 3200ms linear both;
}
.gs-trigger--intro .gs-trigger-mini {
  animation: gs-tail 3200ms ease-out both;
}
.gs-trigger--intro .gs-trigger-mini--b {
  animation-delay: 160ms;
}
@keyframes gs-dissolve {
  0%, 100% { opacity: 1; }
  22%, 78% { opacity: 0; }
}
@keyframes gs-bloom {
  0% { opacity: 0; transform: scale(0.3) rotate(-40deg); }
  24% { opacity: 1; transform: scale(1) rotate(0deg); }
  76% { opacity: 1; transform: scale(1) rotate(0deg); }
  100% { opacity: 0; transform: scale(0.3) rotate(40deg); }
}
@keyframes gs-ta {
  to { --gs-ta: 360deg; }
}
@keyframes gs-tail {
  0%, 55% { opacity: 0; transform: scale(0.3); }
  70% { opacity: 0.9; transform: scale(1); }
  100% { opacity: 0; transform: scale(0.5) translateY(-4px); }
}
@media (prefers-reduced-motion: reduce) {
  .gs-lens,
  .gs-handle,
  .gs-trigger-spark,
  .gs-trigger-mini {
    animation: none !important;
  }
}
</style>
