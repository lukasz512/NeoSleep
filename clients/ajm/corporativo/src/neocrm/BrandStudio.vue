<template>
  <div ref="root" class="bs" data-fig data-brand-studio :style="{ '--grow': grow }">
    <div class="bs__stage">
      <canvas ref="canvas" class="bs__canvas" role="img" :aria-label="t('visuals.brand.alt')" @pointermove="onMove" @pointerleave="tilt = { x: 0, y: 0 }" @click="onPick" />
      <p class="bs__hint hand">{{ t("visuals.brand.studioHint") }}</p>
    </div>
    <div class="bs__controls">
      <div class="bs__bar seg" role="group" :aria-label="t('visuals.brand.brandLabel')">
        <button v-for="n in 3" :key="n" type="button" class="swatch" :data-brand="n - 1" :aria-pressed="brand === n - 1" :aria-label="t(`visuals.brand.names.${n - 1}`)" :title="t(`visuals.brand.names.${n - 1}`)" @click="emit('update:brand', n - 1)"><span class="swatch__dot" /></button>
      </div>
      <div class="bs__bar seg" role="group" :aria-label="t('visuals.brand.langLabel')">
        <button v-for="n in 3" :key="n" type="button" class="seg__btn" :data-lang="n - 1" :aria-pressed="lang === n - 1" @click="emit('update:lang', n - 1)">
          {{ t(`visuals.brand.langs.${n - 1}.code`) }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { Studio3d } from "./brand3d";
import { setStudioProbe, studioLink } from "./studioLink";

const props = defineProps<{ brand: number; lang: number }>();
const emit = defineEmits<{ (e: "update:brand", v: number): void; (e: "update:lang", v: number): void }>();
const { t } = useI18n();
const canvas = ref<HTMLCanvasElement | null>(null);
const root = ref<HTMLElement | null>(null);
/** how far the studio has grown from its card width to the full page width (0..1), driven by the scroll */
const grow = ref(0);
let tilt = { x: 0, y: 0 };
let studio: Studio3d | null = null;
let frame = 0;
let visible = false;
let shownAt = 0;
let observer: IntersectionObserver | null = null;
let resizer: ResizeObserver | null = null;

function loop(now: number): void {
  frame = 0;
  if (!studio || !visible) return;
  if (!shownAt) shownAt = now;
  const l = studioLink();
  // the parcel walks through the shop between the page parcel's flight in and its flight out
  const go = l && l.enter >= 1 && l.after <= 0 ? l.walk : -1;
  studio.render({ intro: (now - shownAt) / 1000, clock: now / 1000, tilt, reduced: false, go });
  frame = requestAnimationFrame(loop);
}
function onScroll(): void {
  const r = root.value?.getBoundingClientRect();
  if (!r) return;
  const vh = window.innerHeight || 1;
  const u = Math.min(1, Math.max(0, (vh * 0.95 - r.top) / (vh * 0.6)));
  grow.value = Math.round(u * u * (3 - 2 * u) * 100) / 100;
}
function start(): void {
  if (!frame && studio && visible) frame = requestAnimationFrame(loop);
}
function ndc(e: MouseEvent): { x: number; y: number } {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) };
}
function onMove(e: PointerEvent): void {
  const p = ndc(e);
  tilt = { x: p.x, y: -p.y };
}
function onPick(e: MouseEvent): void {
  if (!studio) return;
  const p = ndc(e);
  const key = studio.pick(p.x, p.y);
  if (!key) return;
  studio.jump(key, performance.now() / 1000);
  const b = /^brand(\d)$/.exec(key);
  const l = /^lang(\d)$/.exec(key);
  if (b) emit("update:brand", Number(b[1]));
  else if (l) emit("update:lang", Number(l[1]));
  else if (key === "screen") emit("update:brand", (props.brand + 1) % 3);
}
function fit(): void {
  const c = canvas.value;
  if (c && studio) studio.resize(c.clientWidth, c.clientHeight);
}

watch(
  () => [props.brand, props.lang] as const,
  ([b, l]) => studio?.set(b, l, performance.now() / 1000),
);

onMounted(async () => {
  const c = canvas.value;
  if (!c) return;
  observer = new IntersectionObserver(
    (entries) => {
      visible = entries.some((en) => en.isIntersecting);
      if (visible) start();
    },
    { rootMargin: "100px" },
  );
  observer.observe(c);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  const { buildStudio } = await import("./brand3d");
  studio = buildStudio(c, {
    names: [0, 1, 2].map((n) => t(`visuals.brand.names.${n}`)),
    words: [0, 1, 2].map((b) => [0, 1, 2].map((l) => [0, 1, 2].map((i) => t(`visuals.brand.words.${b}.${l}.${i}`)))),
    langs: [0, 1, 2].map((n) => ({ code: t(`visuals.brand.langs.${n}.code`), hello: t(`visuals.brand.langs.${n}.hello`), action: t(`visuals.brand.langs.${n}.action`) })),
  });
  studio.set(props.brand, props.lang, -100);
  setStudioProbe(() => studio?.spots() ?? null);
  fit();
  resizer = new ResizeObserver(fit);
  resizer.observe(c);
  start();
});
onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame);
  observer?.disconnect();
  window.removeEventListener("scroll", onScroll);
  resizer?.disconnect();
  setStudioProbe(null);
  studio?.dispose();
  studio = null;
});
</script>

<style scoped>
.bs {
  --card: min(1040px, calc(100vw - 48px));
  position: relative;
  /* grows with the scroll from the card's width to the page's width: no frame, the page's own paper behind it */
  --w: calc(var(--card) + (100vw - var(--card)) * var(--grow, 0));
  width: var(--w);
  justify-self: start;
  left: 50%;
  translate: -50% 0;
  overflow: hidden;
  background: transparent;
}
.bs__stage {
  position: relative;
  height: clamp(420px, 70svh, 740px);
}
.bs__controls {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 12px 20px;
  padding: 10px 16px 0;
}
.bs__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  cursor: pointer;
  touch-action: pan-y;
}
.seg {
  display: flex;
  gap: 6px;
}
.seg__btn {
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid var(--ncrm-line);
  border-radius: 999px;
  background: transparent;
  color: var(--ncrm-ink);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.seg__btn:hover {
  border-color: var(--ncrm-primary);
}
.seg__btn[aria-pressed="true"] {
  background: var(--ncrm-primary);
  border-color: var(--ncrm-primary);
  color: var(--ncrm-on-primary);
}
.bs__bar {
  padding: 4px;
  border-radius: 999px;
  border: 1px solid var(--ncrm-glass-edge);
  background: var(--ncrm-glass-inner);
  -webkit-backdrop-filter: blur(14px) saturate(1.5);
  backdrop-filter: blur(14px) saturate(1.5);
}
.bs__hint {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  margin: 0;
  padding: 2px 14px;
  border-radius: 999px;
  background: var(--ncrm-glass-inner);
  font-size: 22px;
  white-space: nowrap;
  pointer-events: none;
}
@media (max-width: 599px) {
  .bs__stage {
    height: clamp(300px, 46svh, 400px);
  }
  .bs__hint {
    font-size: 18px;
    white-space: normal;
    width: 90%;
    text-align: center;
  }
}
</style>
