<template>
  <VDialog
    :model-value="modelValue"
    fullscreen
    persistent
    transition="dialog-bottom-transition"
    class="presenter"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="presenter__root" data-testid="presenter">
      <!-- The stage carries the silent rating gesture. Nothing about it is drawn (CORE-440). -->
      <div
        ref="stageRef"
        class="presenter__stage"
        data-testid="presenter-stage"
        @pointerdown="onPointerDown"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
      >
        <canvas ref="canvasRef" class="presenter__canvas" />
        <p v-if="state === 'loading'" class="presenter__status">{{ t("user.presentations.present.loading") }}</p>
        <p v-else-if="state === 'error'" class="presenter__status" role="alert">{{ t("user.presentations.present.loadError") }}</p>
      </div>

      <!-- The page counter, with the quick-config dot as part of it. -->
      <div class="presenter__footer">
        <button
          type="button"
          class="presenter__dot"
          :class="{ 'presenter__dot--open': configOpen }"
          :aria-label="t('user.presentations.present.config')"
          :aria-expanded="configOpen"
          data-testid="presenter-dot"
          @click.stop="configOpen = !configOpen"
        >
          <span class="presenter__dot-mark" />
        </button>
        <span class="presenter__counter" data-testid="presenter-counter">{{ counterText }}</span>
      </div>

      <div v-if="configOpen" class="presenter__config" data-testid="presenter-config" @pointerdown.stop @pointerup.stop>
        <div class="presenter__config-head">
          <strong>{{ t("user.presentations.present.config") }}</strong>
          <AppButton variant="flat" size="small" data-testid="presenter-finish" :loading="saving" @click="finish">
            {{ t("user.presentations.close") }}
          </AppButton>
        </div>
        <p class="presenter__config-hint">{{ t("user.presentations.present.configHint") }}</p>
        <ul class="presenter__pages">
          <li v-for="(p, i) in pages" :key="p.n" class="presenter__page" :class="{ 'presenter__page--off': !p.shown }">
            <VCheckboxBtn
              :model-value="p.shown"
              density="compact"
              :aria-label="t('user.presentations.present.skip')"
              :data-testid="`presenter-page-toggle-${p.n}`"
              @update:model-value="setShown(p.n, Boolean($event))"
            />
            <span class="presenter__page-name">{{ t("user.presentations.present.pageN", { n: p.n }) }}</span>
            <AppButton icon variant="text" size="small" :disabled="i === 0" :aria-label="t('user.presentations.present.moveUp')" @click="move(i, -1)">
              <VIcon icon="mdi-chevron-up" />
            </AppButton>
            <AppButton icon variant="text" size="small" :disabled="i === pages.length - 1" :aria-label="t('user.presentations.present.moveDown')" @click="move(i, 1)">
              <VIcon icon="mdi-chevron-down" />
            </AppButton>
          </li>
        </ul>
      </div>
    </div>
  </VDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "./AppButton.vue";
import { apiFetch } from "../composables/useApi";
import { showErrorToast } from "../composables/useErrorToast";
import { createSlideTracker, isPageSwipe, isRatingDrag, ratingFromPosition } from "../utils/presenterRating";

export interface PresenterPresentation {
  id: string;
  title: string;
  url: string;
}

export interface SavedShowing {
  id: string;
  slide_views: { slide: number; duration_sec: number; rating: number | null }[];
  total_duration_sec: number;
  average_rating: number | null;
}

const props = defineProps<{ modelValue: boolean; presentation: PresenterPresentation | null }>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  saved: [showing: SavedShowing];
  failed: [];
}>();

const { t } = useI18n();

interface PageEntry {
  n: number;
  shown: boolean;
}

type PdfPage = {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> };
};
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage>; destroy: () => Promise<void> };

const stageRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const state = ref<"loading" | "ready" | "error">("loading");
const pages = ref<PageEntry[]>([]);
const index = ref(0);
const configOpen = ref(false);
const saving = ref(false);

let doc: PdfDoc | null = null;
let tracker = createSlideTracker();
let startedAt = new Date();
let pointerStart: { x: number; y: number } | null = null;

const active = computed(() => pages.value.filter((p) => p.shown));
const currentPage = computed(() => active.value[index.value]?.n ?? null);
const counterText = computed(() =>
  t("user.presentations.present.counter", { page: String(index.value + 1).padStart(2, "0") })
);

async function load() {
  state.value = "loading";
  pages.value = [];
  index.value = 0;
  configOpen.value = false;
  tracker = createSlideTracker();
  startedAt = new Date();
  try {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const url = props.presentation?.url ?? "";
    doc = (await pdfjs.getDocument({ url }).promise) as unknown as PdfDoc;
    pages.value = Array.from({ length: doc.numPages }, (_, i) => ({ n: i + 1, shown: true }));
    state.value = "ready";
    await nextTick();
    await draw();
  } catch (err) {
    reportCaught(err, { where: "PresentationPresenter.load" });
    state.value = "error";
    emit("failed");
  }
}

async function draw() {
  const n = currentPage.value;
  const canvas = canvasRef.value;
  const stage = stageRef.value;
  if (!doc || n === null || !canvas || !stage) return;
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(stage.clientWidth / base.width, stage.clientHeight / base.height);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale: scale * ratio });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.style.width = `${Math.floor(viewport.width / ratio)}px`;
  canvas.style.height = `${Math.floor(viewport.height / ratio)}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  await page.render({ canvasContext: ctx, viewport }).promise;
  tracker.show(n, Date.now());
}

function go(delta: number) {
  const next = index.value + delta;
  if (next < 0 || next >= active.value.length) return;
  index.value = next;
  void draw();
}

function setShown(n: number, shown: boolean) {
  const entry = pages.value.find((p) => p.n === n);
  if (!entry) return;
  const wasCurrent = currentPage.value;
  entry.shown = shown;
  if (active.value.length === 0) {
    entry.shown = true;
    return;
  }
  const at = active.value.findIndex((p) => p.n === wasCurrent);
  index.value = at >= 0 ? at : Math.min(index.value, active.value.length - 1);
  void draw();
}

function move(i: number, delta: number) {
  const wasCurrent = currentPage.value;
  const target = i + delta;
  if (target < 0 || target >= pages.value.length) return;
  const copy = [...pages.value];
  [copy[i], copy[target]] = [copy[target], copy[i]];
  pages.value = copy;
  const at = active.value.findIndex((p) => p.n === wasCurrent);
  if (at >= 0) index.value = at;
}

function onPointerDown(e: PointerEvent) {
  pointerStart = { x: e.clientX, y: e.clientY };
  // Capture, so a release over the footer or outside the stage still ends this gesture on the stage.
  stageRef.value?.setPointerCapture?.(e.pointerId);
}

function onPointerCancel() {
  pointerStart = null;
}

function onPointerUp(e: PointerEvent) {
  const start = pointerStart;
  pointerStart = null;
  const stage = stageRef.value;
  const n = currentPage.value;
  if (!start || !stage || n === null || state.value !== "ready") return;
  if (configOpen.value) {
    configOpen.value = false;
    return;
  }
  const dx = e.clientX - start.x;
  const dy = e.clientY - start.y;
  if (isRatingDrag(dx, dy)) {
    const rect = stage.getBoundingClientRect();
    tracker.rate(n, ratingFromPosition(e.clientY, rect.top, rect.height));
    // The doctor sees nothing; the rep feels a short tick where the device allows it.
    if (typeof navigator.vibrate === "function") navigator.vibrate(12);
    return;
  }
  if (isPageSwipe(dx, dy)) {
    go(dx < 0 ? 1 : -1);
    return;
  }
  if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
    const rect = stage.getBoundingClientRect();
    go(e.clientX - rect.left > rect.width / 2 ? 1 : -1);
  }
}

function onKey(e: KeyboardEvent) {
  if (!props.modelValue || state.value !== "ready") return;
  if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") go(1);
  else if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1);
  else if (e.key === "Escape") void finish();
}

async function finish() {
  if (saving.value || !props.presentation) return;
  saving.value = true;
  const endedAt = new Date();
  const slideViews = tracker.finish(endedAt.getTime());
  try {
    const res = await apiFetch(`/api/v1/presentation/${props.presentation.id}/showing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ started_at: startedAt.toISOString(), ended_at: endedAt.toISOString(), slide_views: slideViews }),
    });
    if (res.ok) {
      emit("saved", (await res.json()) as SavedShowing);
      emit("update:modelValue", false);
    }
  } catch (err) {
    reportCaught(err, { where: "PresentationPresenter.finish" });
    showErrorToast(err, { icon: "nav-presentations" });
  } finally {
    saving.value = false;
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      window.addEventListener("keydown", onKey);
      void nextTick(load);
    } else {
      window.removeEventListener("keydown", onKey);
      void doc?.destroy();
      doc = null;
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  void doc?.destroy();
});
</script>

<style scoped>
.presenter__root {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100vw;
  height: 100vh;
  background: #000;
  color: #fff;
  user-select: none;
  touch-action: none;
}

.presenter__stage {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.presenter__canvas {
  background: #fff;
}

.presenter__status {
  position: absolute;
  color: rgb(255 255 255 / 0.7);
}

.presenter__footer {
  position: absolute;
  left: 16px;
  bottom: 8px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.12em;
  font-size: 0.8125rem;
  font-weight: 600;
  color: rgb(255 255 255 / 0.55);
}

/* 44px hit area, 8px mark: almost invisible until it is hovered or opened. */
.presenter__dot {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin: -8px 0 -8px -8px;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.presenter__dot-mark {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgb(var(--v-theme-primary));
  opacity: 0.55;
  transition: opacity 160ms ease, box-shadow 160ms ease;
}

.presenter__dot:hover .presenter__dot-mark,
.presenter__dot:focus-visible .presenter__dot-mark,
.presenter__dot--open .presenter__dot-mark {
  opacity: 1;
  box-shadow: 0 0 0 4px rgb(var(--v-theme-primary) / 0.25);
}

.presenter__config {
  position: absolute;
  left: 16px;
  bottom: 56px;
  width: min(360px, calc(100vw - 32px));
  max-height: 60vh;
  overflow-y: auto;
  padding: 16px;
  border-radius: 16px;
  background: rgb(14 36 33 / 0.78);
  backdrop-filter: var(--glass-blur, blur(24px) saturate(200%) brightness(1.1));
  -webkit-backdrop-filter: var(--glass-blur, blur(24px) saturate(200%) brightness(1.1));
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.22), inset 0 0 0 1px rgb(255 255 255 / 0.06), 0 8px 28px rgb(0 0 0 / 0.5);
}

.presenter__config-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.presenter__config-hint {
  margin: 8px 0 12px;
  font-size: 0.8125rem;
  color: rgb(255 255 255 / 0.65);
}

.presenter__pages {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.presenter__page {
  display: flex;
  align-items: center;
  gap: 8px;
}

.presenter__page--off .presenter__page-name {
  opacity: 0.5;
}

.presenter__page-name {
  flex: 1;
  font-size: 0.875rem;
}
</style>
