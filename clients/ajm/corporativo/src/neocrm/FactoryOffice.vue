<template>
  <div ref="scroller" class="fac" data-fig data-factory>
    <div class="fac__stage">
      <canvas ref="canvas" class="fac__canvas" role="img" :aria-label="t('visuals.security.office.alt')" @pointermove="onMove" @pointerleave="tilt = { x: 0, y: 0 }" @click="onPick" />
      <div class="fac__caption" aria-live="polite">
        <span class="fac__step hand">{{ step + 1 }} / 5</span>
        <h3 class="fac__title">{{ t(`visuals.security.office.stepTitles.${step}`) }}</h3>
        <p class="fac__body">{{ stepBody }}</p>
      </div>
      <ol class="fac__dots" aria-hidden="true">
        <li v-for="n in 5" :key="n" :class="{ 'is-on': step === n - 1 }" />
      </ol>
      <p class="fac__hint hand">{{ t("visuals.security.office.hint") }}</p>
      <aside v-if="info" class="fac__info" role="status">
        <strong>{{ t(`visuals.security.office.info.${info}.0`) }}</strong>
        <span>{{ t(`visuals.security.office.info.${info}.1`) }}</span>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { Office3d } from "./office3d";
import { officeLink, setOfficeProbe } from "./factoryLink";

const { t, te } = useI18n();
const scroller = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const step = ref(0);
const info = ref<string | null>(null);
let tilt = { x: 0, y: 0 };

/** The three middle steps tell the section's own facts; the first and last have their own line. */
const stepBody = computed(() => {
  if (step.value === 0) return t("visuals.security.office.stepIn");
  if (step.value === 4) return t("visuals.security.office.stepOut");
  return t(`sections.security.items.${step.value - 1}.body`);
});

let office: Office3d | null = null;
let frame = 0;
let visible = false;
let infoTimer = 0;
let observer: IntersectionObserver | null = null;
let resizer: ResizeObserver | null = null;

function progress(): number {
  const el = scroller.value;
  if (!el) return 0;
  const r = el.getBoundingClientRect();
  const span = Math.max(1, r.height - window.innerHeight);
  return Math.min(1, Math.max(0, -r.top / span));
}

function loop(now: number): void {
  frame = 0;
  if (!office || !visible) return;
  // the entrance is tied to the scroll: the stage rising into the window is the camera flying in, and it is done when the stage is pinned
  const link = officeLink();
  const enter = link ? link.enter : 1;
  step.value = office.render({ p: progress(), intro: enter * 3.5, clock: now / 1000, tilt, reduced: false, hideBox: enter < 1 });
  frame = requestAnimationFrame(loop);
}

function start(): void {
  if (!frame && office && visible) frame = requestAnimationFrame(loop);
}

function ndc(e: PointerEvent | MouseEvent): { x: number; y: number } {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) };
}

function onMove(e: PointerEvent): void {
  const p = ndc(e);
  tilt = { x: p.x, y: -p.y };
}

function onPick(e: MouseEvent): void {
  if (!office) return;
  const p = ndc(e);
  const key = office.pick(p.x, p.y);
  if (!key) return;
  office.jump(key, performance.now() / 1000);
  if (te(`visuals.security.office.info.${key}.0`)) {
    info.value = key;
    window.clearTimeout(infoTimer);
    infoTimer = window.setTimeout(() => (info.value = null), 4200);
  }
}

function fit(): void {
  const c = canvas.value;
  if (c && office) office.resize(c.clientWidth, c.clientHeight);
}

onMounted(async () => {
  const c = canvas.value;
  const s = scroller.value;
  if (!c || !s) return;
  observer = new IntersectionObserver(
    (entries) => {
      visible = entries.some((en) => en.isIntersecting);
      if (visible) start();
    },
    { rootMargin: "100px" },
  );
  observer.observe(s);
  const { buildOffice } = await import("./office3d");
  office = buildOffice(c, { bubbles: [0, 1, 2, 3, 4].map((n) => t(`visuals.security.office.bubbles.${n}`)) });
  fit();
  setOfficeProbe(() => office?.rest() ?? null);
  resizer = new ResizeObserver(fit);
  resizer.observe(c);
  start();
});

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame);
  window.clearTimeout(infoTimer);
  observer?.disconnect();
  resizer?.disconnect();
  setOfficeProbe(null);
  office?.dispose();
  office = null;
});
</script>

<style scoped>
/* immersive: the office breaks out of the page column and fills the window edge to edge */
.fac {
  position: relative;
  width: 100vw;
  margin-left: calc(50% - 50vw);
  height: 520vh;
  height: 520svh;
}
.fac__stage {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100svh;
  min-height: 480px;
  overflow: hidden;
  background: var(--ncrm-tint);
}
.fac__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  cursor: pointer;
  touch-action: pan-y;
}
.fac__caption {
  position: absolute;
  left: max(16px, 4vw);
  bottom: 24px;
  max-width: min(420px, calc(100% - 32px));
  padding: 16px 20px;
  border-radius: 20px;
  border: 1px solid var(--ncrm-glass-edge);
  background: var(--ncrm-glass-inner);
  -webkit-backdrop-filter: blur(14px) saturate(1.5);
  backdrop-filter: blur(14px) saturate(1.5);
  color: var(--ncrm-ink);
  pointer-events: none;
}
.fac__step {
  font-size: 24px;
  color: var(--ncrm-warm-ink);
}
.fac__title {
  margin: 0 0 4px;
  font-size: 20px;
  line-height: 1.2;
}
.fac__body {
  margin: 0;
  font-size: 15px;
  line-height: 1.45;
  color: var(--ncrm-muted);
}
.fac__dots {
  position: absolute;
  top: 88px;
  right: max(16px, 4vw);
  display: flex;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.fac__dots li {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--ncrm-line);
  transition: background 0.3s, transform 0.3s;
}
.fac__dots li.is-on {
  background: var(--ncrm-primary);
  transform: scale(1.3);
}
.fac__hint {
  position: absolute;
  top: 88px;
  left: max(16px, 4vw);
  margin: 0;
  padding: 4px 14px;
  border-radius: 999px;
  background: var(--ncrm-glass-inner);
  font-size: 22px;
  color: var(--ncrm-ink);
  pointer-events: none;
}
.fac__info {
  position: absolute;
  right: 16px;
  bottom: 16px;
  display: grid;
  gap: 4px;
  max-width: 260px;
  padding: 12px 16px;
  border-radius: 16px;
  background: var(--ncrm-band);
  color: var(--ncrm-on-band);
  font-size: 14px;
  line-height: 1.4;
}
@media (max-width: 599px) {
  /* a phone: the dots above the hint, the card above the page's own play and sound buttons */
  .fac__dots {
    top: 80px;
    right: auto;
    left: 50%;
    transform: translateX(-50%);
  }
  .fac__hint {
    top: 104px;
    right: 16px;
    font-size: 18px;
    text-align: center;
  }
  .fac__caption {
    bottom: 72px;
  }
  .fac__info {
    right: 16px;
    bottom: auto;
    top: 170px;
  }
}
</style>
