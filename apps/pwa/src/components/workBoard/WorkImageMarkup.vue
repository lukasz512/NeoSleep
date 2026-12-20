<template>
  <VDialog :model-value="true" fullscreen transition="dialog-bottom-transition" @update:model-value="!$event && emit('cancel')">
    <div class="markup" data-testid="work-markup">
      <div class="markup__bar">
        <AppButton variant="text" data-testid="work-markup-cancel" @click="emit('cancel')">{{ t("workBoard.markup.cancel") }}</AppButton>
        <AppButton variant="text" :disabled="!strokes" data-testid="work-markup-undo" @click="clearStrokes">{{ t("workBoard.markup.clear") }}</AppButton>
        <AppButton color="primary" variant="flat" data-testid="work-markup-save" @click="save">{{ t("workBoard.markup.save") }}</AppButton>
      </div>
      <p class="markup__hint">{{ t("workBoard.markup.hint") }}</p>
      <canvas
        ref="canvas"
        class="markup__canvas"
        data-testid="work-markup-canvas"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
      />
    </div>
  </VDialog>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from "vue";
import { useI18n } from "vue-i18n";
import AppButton from "../AppButton.vue";

/**
 * Draw on a screenshot before it is attached (CORE-595, P6): one red pen, Clear, Save. The saved PNG
 * replaces the queued file, so the ticket shows the circle around the problem.
 */
const props = defineProps<{ file: File }>();
const emit = defineEmits<{ save: [file: File]; cancel: [] }>();
const { t } = useI18n();

const MAX_SIDE = 1600;
const canvas = ref<HTMLCanvasElement | null>(null);
const strokes = ref(0);
let drawing = false;
let objectUrl = "";
let source: HTMLImageElement | null = null;

function context(): CanvasRenderingContext2D | null {
  return canvas.value?.getContext("2d") ?? null;
}

function paintSource(): void {
  const el = canvas.value;
  const ctx = context();
  if (!el || !ctx) return;
  if (source?.naturalWidth) {
    const scale = Math.min(1, MAX_SIDE / Math.max(source.naturalWidth, source.naturalHeight));
    el.width = Math.round(source.naturalWidth * scale);
    el.height = Math.round(source.naturalHeight * scale);
    ctx.drawImage(source, 0, 0, el.width, el.height);
  } else {
    el.width = el.width || 800;
    el.height = el.height || 600;
  }
  ctx.strokeStyle = "#e5322d";
  ctx.lineWidth = Math.max(4, Math.round(el.width / 160));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

onMounted(() => {
  paintSource();
  objectUrl = URL.createObjectURL(props.file);
  const img = new Image();
  img.onload = () => {
    source = img;
    paintSource();
  };
  img.src = objectUrl;
});
onBeforeUnmount(() => {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
});

function point(event: PointerEvent): { x: number; y: number } {
  const el = canvas.value as HTMLCanvasElement;
  const box = el.getBoundingClientRect();
  const w = box.width || el.width;
  const h = box.height || el.height;
  return { x: ((event.clientX - box.left) / w) * el.width, y: ((event.clientY - box.top) / h) * el.height };
}

function down(event: PointerEvent): void {
  const ctx = context();
  if (!ctx) return;
  drawing = true;
  (event.target as Element).setPointerCapture?.(event.pointerId);
  const { x, y } = point(event);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 0.01, y);
  ctx.stroke();
}
function move(event: PointerEvent): void {
  const ctx = context();
  if (!drawing || !ctx) return;
  const { x, y } = point(event);
  ctx.lineTo(x, y);
  ctx.stroke();
}
function up(): void {
  if (drawing) strokes.value += 1;
  drawing = false;
}

function clearStrokes(): void {
  strokes.value = 0;
  paintSource();
}

function save(): void {
  canvas.value?.toBlob((blob) => {
    if (!blob) {
      emit("cancel");
      return;
    }
    const base = props.file.name.replace(/\.[^.]+$/, "");
    emit("save", new File([blob], `${base}-marked.png`, { type: "image/png" }));
  }, "image/png");
}
</script>

<style scoped>
.markup {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  background: rgb(var(--v-theme-surface));
}
.markup__bar {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.markup__hint {
  margin: 0;
  font-size: 14px;
  opacity: 0.7;
}
.markup__canvas {
  flex: 1;
  min-height: 0;
  width: 100%;
  object-fit: contain;
  touch-action: none;
  border-radius: 12px;
  background: rgb(var(--v-theme-background));
}
</style>
