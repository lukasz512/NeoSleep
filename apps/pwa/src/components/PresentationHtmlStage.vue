<template>
  <div ref="hostRef" class="html-stage" data-testid="html-stage" />
</template>

<script setup lang="ts">
/**
 * Draws one HTML deck slide (CORE-500) on a fixed 1920x1080 canvas scaled to fit. The slide lives in a
 * shadow root so the deck CSS cannot leak into the app and the app CSS cannot reach the slide. Content
 * is sanitized by parseDeck before it arrives here. A new slide replays its arrival animations, a new
 * step only reveals fragments.
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { counterReset, scopeCss } from "../utils/htmlDeck";

const props = defineProps<{
  css: string;
  slideHtml: string;
  /** 1-based position in the deck, for the deck's own page counter. */
  slideNumber: number;
  /** Fragments revealed so far. */
  step: number;
  /** Show every fragment, no animation replay (the speaker's next-slide preview). */
  frozen?: boolean;
}>();

const BASE_CSS = `
:host{display:block;position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;background:#000}
.canvas>section{position:absolute;inset:0;width:1920px;height:1080px;overflow:hidden;display:flex;flex-direction:column}
.fragment{opacity:0;transform:translateY(24px);transition:opacity .6s,transform .6s}
.fragment.visible{opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.play *{animation:none!important}.fragment{transition:none}}
`;

// After the deck CSS and more specific than its `body` rules, which must not move or resize the stage.
const STAGE_CSS = `:host>.canvas{display:block;position:absolute;left:0;top:0;width:1920px;height:1080px;margin:0;transform-origin:0 0}`;

const hostRef = ref<HTMLElement | null>(null);
let shadow: ShadowRoot | null = null;
let canvas: HTMLElement | null = null;
let observer: ResizeObserver | null = null;

function mount() {
  const host = hostRef.value;
  if (!host) return;
  shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  shadow.innerHTML = "";
  const style = document.createElement("style");
  style.textContent = `${BASE_CSS}\n${scopeCss(props.css)}\n${STAGE_CSS}`;
  canvas = document.createElement("div");
  canvas.className = "canvas";
  canvas.innerHTML = props.slideHtml;
  canvas.style.counterReset = counterReset(props.css, props.slideNumber);
  shadow.append(style, canvas);
  const slide = canvas.firstElementChild;
  slide?.classList.add("cur");
  if (!props.frozen) slide?.classList.add("play");
  applySteps();
  scale();
}

function applySteps() {
  if (!canvas) return;
  const fragments = Array.from(canvas.querySelectorAll(".fragment"));
  fragments.forEach((el, i) => el.classList.toggle("visible", props.frozen === true || i < props.step));
}

function scale() {
  const host = hostRef.value;
  if (!host || !canvas) return;
  const width = host.clientWidth;
  if (width > 0) canvas.style.transform = `scale(${width / 1920})`;
}

onMounted(() => {
  mount();
  if (typeof ResizeObserver !== "undefined" && hostRef.value) {
    observer = new ResizeObserver(scale);
    observer.observe(hostRef.value);
  }
});

onBeforeUnmount(() => observer?.disconnect());

watch(() => [props.slideHtml, props.css], mount);
watch(() => [props.step, props.frozen], applySteps);
</script>

<style scoped>
.html-stage {
  width: 100%;
}
</style>
