<template>
  <div class="pk-sky" aria-hidden="true" data-testid="patient-sky" :data-part="part">
    <div v-for="layer in LAYERS" :key="layer.part" class="pk-sky__layer" :class="{ 'pk-sky__layer--on': layer.part === part }" :style="{ background: layer.bg }" :data-layer="layer.part">
      <span v-for="(b, i) in layer.blobs" :key="i" class="pk-sky__blob" :style="b" />
      <template v-if="layer.part === 'night'">
        <span v-for="s in STARS" :key="s.left" class="pk-sky__star" :style="s" />
      </template>
    </div>
    <span class="pk-sky__sheen" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { dayPartAt, type DayPart } from "./dayPart";
import "./patient-kit.css";

const props = defineProps<{ part?: DayPart }>();

const clock = ref(new Date());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(() => (clock.value = new Date()), 60_000);
});
onBeforeUnmount(() => clearInterval(timer));

const part = computed<DayPart>(() => props.part ?? dayPartAt(clock.value));

const blob = (left: string, top: string, size: string, color: string, x: string, y: string, t: string, d: string) => ({
  left, top, width: size, height: size, background: color, "--x": x, "--y": y, "--t": t, "--d": d,
});

const LAYERS: { part: DayPart; bg: string; blobs: Record<string, string>[] }[] = [
  {
    part: "morning",
    bg: "linear-gradient(180deg,#C4CDD2,#D9D4CD 62%,#DADFE0)",
    blobs: [blob("-90px", "-60px", "300px", "#D6CCBE", "80px", "70px", "11s", "-2s"), blob("190px", "120px", "260px", "#B9CBC8", "-70px", "60px", "13s", "-5s")],
  },
  {
    part: "day",
    bg: "linear-gradient(180deg,#BFCBCD,#CBD5D9 55%,#D8DFE2)",
    blobs: [blob("-100px", "-80px", "320px", "#8FB1B0", "90px", "80px", "12s", "-1s"), blob("200px", "140px", "280px", "#A9C2CC", "-80px", "50px", "14s", "-6s")],
  },
  {
    part: "night",
    bg: "linear-gradient(180deg,#0A1830,#07141B 55%,#04090E)",
    blobs: [blob("-110px", "-40px", "320px", "rgba(55,80,110,.7)", "100px", "60px", "13s", "-2s"), blob("180px", "210px", "280px", "rgba(30,70,80,.6)", "-90px", "70px", "15s", "-7s")],
  },
];

const STARS = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 37 + 11) % 96}%`,
  top: `${(i * 53 + 7) % 60}%`,
  width: i % 3 === 0 ? "3px" : "2px",
  height: i % 3 === 0 ? "3px" : "2px",
  "--d": `${-(i % 5)}s`,
}));
</script>

<style>
.pk-sky { position: fixed; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }
.pk-sky__layer { position: absolute; inset: 0; opacity: 0; transition: opacity 1.1s ease; overflow: hidden; }
.pk-sky__layer--on { opacity: 1; }
.pk-sky__blob { position: absolute; border-radius: 50%; opacity: 0.38; filter: blur(72px); animation: pk-drift calc(var(--t) * 4) ease-in-out infinite alternate; animation-delay: var(--d); }
.pk-sky__star { position: absolute; border-radius: 50%; background: #fff; animation: pk-twinkle 3s ease-in-out infinite; animation-delay: var(--d); }
.pk-sky__sheen { position: absolute; top: -20%; bottom: -20%; left: -60%; width: 60%; background: linear-gradient(100deg, transparent, rgba(255,255,255,.3), transparent); transform: skewX(-14deg); animation: pk-sheen-drift 34s ease-in-out infinite alternate; }
@keyframes pk-drift { from { transform: translate(0, 0) scale(1); } to { transform: translate(var(--x), var(--y)) scale(1.35); } }
@keyframes pk-twinkle { 50% { opacity: 0.1; } }
@keyframes pk-sheen-drift { to { transform: translateX(280%) skewX(-14deg); } }
@media (prefers-reduced-motion: reduce) {
  .pk-sky__blob, .pk-sky__star, .pk-sky__sheen { animation: none; }
  .pk-sky__layer { transition: none; }
}
</style>
