<template>
  <span class="app-mascot" :class="[`app-mascot--${scene}`, `app-mascot--${size}`, `app-mascot--${resolvedTone}`]" aria-hidden="true">
    <svg viewBox="0 0 200 160" focusable="false">
      <ellipse class="app-mascot__halo" cx="100" cy="80" rx="100" ry="80" />
      <ellipse class="app-mascot__shadow" cx="100" cy="138" rx="58" ry="6" />

      <text v-if="scene === 'not-found'" class="app-mascot__float app-mascot__code" x="100" y="46" text-anchor="middle">404</text>

      <g :transform="bodyTransform">
        <g class="app-mascot__float">
          <g class="app-mascot__breath">
            <circle class="app-mascot__body" r="42" />
            <circle class="app-mascot__cheek" cx="-27" cy="7" r="5.5" />
            <circle class="app-mascot__cheek" cx="27" cy="7" r="5.5" />
            <g v-if="eyes === 'open'" class="app-mascot__eyes" :class="{ 'app-mascot__eyes--glance': scene === 'no-results' || scene === 'not-found' }">
              <circle class="app-mascot__eye" cx="-14" cy="-8" r="4.5" />
              <circle class="app-mascot__eye" cx="14" cy="-8" r="4.5" />
            </g>
            <path v-else class="app-mascot__line" d="M-21-8q7 7 14 0M7-8q7 7 14 0" />
            <path v-if="scene === 'error' || scene === 'offline'" class="app-mascot__line app-mascot__mouth" d="M-10 17q10-9 20 0" />
            <path v-else class="app-mascot__line app-mascot__mouth" d="M-15 8q15 17 30 0" />
            <path v-if="scene === 'empty'" class="app-mascot__line app-mascot__wave" d="M-42 8q-16-2-18-18" />
          </g>
        </g>
      </g>

      <g v-if="scene === 'no-results'" transform="translate(138 84)">
        <g class="app-mascot__magnifier">
          <circle class="app-mascot__lens" r="17" />
          <path class="app-mascot__line app-mascot__handle" d="M13 13L27 27" />
        </g>
      </g>
      <text v-if="scene === 'no-results' || scene === 'not-found'" class="app-mascot__question app-mascot__float" x="58" y="42" text-anchor="middle">?</text>
      <text
        v-if="scene === 'no-results' || scene === 'not-found'"
        class="app-mascot__question app-mascot__float app-mascot__question--late"
        x="142"
        y="40"
        text-anchor="middle"
      >
        ?
      </text>

      <g v-if="scene === 'empty'" transform="translate(156 52)">
        <g class="app-mascot__badge">
          <circle class="app-mascot__badge-dot" r="15" />
          <path class="app-mascot__line app-mascot__plus" d="M0-7v14M-7 0h14" />
        </g>
      </g>

      <template v-if="scene === 'free-day'">
        <text v-for="(z, i) in 3" :key="z" class="app-mascot__zz" :style="{ animationDelay: `${i * 1.1}s` }" :x="138 + i * 11" :y="62 - i * 13" text-anchor="middle">z</text>
      </template>

      <template v-if="scene === 'offline'">
        <path class="app-mascot__line app-mascot__cable" d="M108 106c18 26 34 26 42 6" />
        <g transform="translate(156 92)">
          <g class="app-mascot__plug">
            <rect x="-13" y="-12" width="26" height="28" rx="11" />
            <path class="app-mascot__line" d="M-6-14v-10M6-14v-10" />
          </g>
        </g>
      </template>

      <template v-if="scene === 'loading'">
        <circle v-for="(x, i) in [82, 100, 118]" :key="x" class="app-mascot__dot" :cx="x" cy="146" r="5" :style="{ animationDelay: `${i * 0.18}s` }" />
      </template>
    </svg>
  </span>
</template>

<script lang="ts">
export type MascotScene = "no-results" | "empty" | "free-day" | "error" | "offline" | "loading" | "not-found";
export type MascotTone = "light" | "full";
</script>

<script setup lang="ts">
// CORE-567: the one round, smiling character every empty, error and loading state shares (packages/ui, so every
// app gets it). Colours come only from the theme (primary + surface), so a tenant's brand colour recolours it.
// Light look for calm states, full colour for errors (design "Okragly usmiech", decision D1).
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    scene: MascotScene;
    size?: "big" | "mini";
    /** Defaults to full colour for error/offline and the light look elsewhere. */
    tone?: MascotTone;
  }>(),
  { size: "big", tone: undefined },
);

const resolvedTone = computed<MascotTone>(() => props.tone ?? (props.scene === "error" || props.scene === "offline" ? "full" : "light"));
const eyes = computed(() => (props.scene === "free-day" || props.scene === "loading" ? "closed" : "open"));
const bodyTransform = computed(() => {
  switch (props.scene) {
    case "no-results":
      return "translate(86 92)";
    case "free-day":
      return "translate(94 96)";
    case "offline":
      return "translate(68 88) scale(0.85)";
    case "loading":
      return "translate(100 84) scale(0.8)";
    case "not-found":
      return "translate(100 100) scale(0.85)";
    case "error":
      return "translate(100 90)";
    default:
      return "translate(100 92)";
  }
});
</script>

<style scoped>
.app-mascot {
  --m1: rgb(var(--v-theme-primary));
  --m2: color-mix(in srgb, rgb(var(--v-theme-primary)) 38%, transparent);
  --m3: rgb(var(--v-theme-surface));
  display: block;
  width: min(100%, 220px);
  margin-inline: auto;
  line-height: 0;
}

.app-mascot--mini {
  width: min(100%, 112px);
}

.app-mascot svg {
  width: 100%;
  height: auto;
  display: block;
  overflow: visible;
}

.app-mascot svg :is(g, circle, path, text, rect) {
  transform-box: fill-box;
  transform-origin: center;
}

.app-mascot__halo {
  fill: var(--m1);
  opacity: 0.09;
}

.app-mascot__shadow {
  fill: var(--m1);
  opacity: 0.12;
}

.app-mascot__body {
  fill: var(--m3);
  stroke: var(--m1);
  stroke-width: 6;
}

.app-mascot--full .app-mascot__body {
  fill: var(--m1);
}

.app-mascot__cheek {
  fill: var(--m2);
}

.app-mascot__eye {
  fill: var(--m1);
  animation: app-mascot-blink 4.2s infinite;
}

.app-mascot--full .app-mascot__eye {
  fill: var(--m3);
}

.app-mascot__line {
  fill: none;
  stroke: var(--m1);
  stroke-width: 5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.app-mascot--full .app-mascot__mouth,
.app-mascot--full .app-mascot__body ~ .app-mascot__line:not(.app-mascot__wave) {
  stroke: var(--m3);
}

.app-mascot__wave {
  stroke-width: 6;
  transform-origin: 100% 100%;
  animation: app-mascot-wave 1.4s ease-in-out infinite alternate;
}

.app-mascot__lens {
  fill: var(--m3);
  stroke: var(--m1);
  stroke-width: 7;
}

.app-mascot__handle {
  stroke-width: 9;
}

.app-mascot__magnifier {
  animation: app-mascot-search 5s ease-in-out infinite;
}

.app-mascot__eyes--glance {
  animation: app-mascot-glance 4s ease-in-out infinite;
}

.app-mascot__question,
.app-mascot__code,
.app-mascot__zz {
  fill: var(--m1);
  font: 800 24px ui-rounded, "SF Pro Rounded", system-ui, sans-serif;
}

.app-mascot__code {
  font-size: 42px;
}

.app-mascot__zz {
  font-size: 15px;
  opacity: 0;
  animation: app-mascot-zz 3.3s ease-in-out infinite;
}

.app-mascot__question--late {
  animation-delay: 1.2s;
}

.app-mascot__badge-dot,
.app-mascot__plug rect {
  fill: var(--m1);
}

.app-mascot__plus {
  stroke: var(--m3);
  stroke-width: 4;
}

.app-mascot__badge {
  animation: app-mascot-breathe 4.8s ease-in-out infinite;
}

.app-mascot__plug {
  animation: app-mascot-unplug 2.6s ease-in-out infinite;
}

.app-mascot__dot {
  fill: var(--m1);
  animation: app-mascot-dot 1.1s ease-in-out infinite;
}

.app-mascot__float {
  animation: app-mascot-float 4.5s ease-in-out infinite alternate;
}

.app-mascot__breath {
  animation: app-mascot-breathe-soft 4.8s ease-in-out infinite;
}

@keyframes app-mascot-float {
  from {
    translate: 0 -4px;
  }
  to {
    translate: 0 4px;
  }
}

@keyframes app-mascot-breathe-soft {
  0%,
  100% {
    scale: 0.96;
  }
  50% {
    scale: 1.04;
  }
}

@keyframes app-mascot-breathe {
  0%,
  100% {
    scale: 0.92;
  }
  50% {
    scale: 1.08;
  }
}

@keyframes app-mascot-blink {
  0%,
  92%,
  100% {
    scale: 1 1;
  }
  95% {
    scale: 1 0.1;
  }
}

@keyframes app-mascot-glance {
  0%,
  20%,
  100% {
    translate: 0 0;
  }
  35%,
  55% {
    translate: 8px -2px;
  }
  70%,
  85% {
    translate: -7px -2px;
  }
}

@keyframes app-mascot-wave {
  to {
    rotate: 22deg;
  }
}

@keyframes app-mascot-search {
  0%,
  100% {
    translate: 0 0;
  }
  25% {
    translate: -14px -10px;
  }
  50% {
    translate: 8px -14px;
  }
  75% {
    translate: 10px 6px;
  }
}

@keyframes app-mascot-zz {
  0% {
    opacity: 0;
    translate: -4px 8px;
  }
  40% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    translate: 6px -10px;
  }
}

@keyframes app-mascot-unplug {
  50% {
    translate: 8px -4px;
    rotate: 8deg;
  }
}

@keyframes app-mascot-dot {
  40% {
    translate: 0 -9px;
  }
}

/* Reduced motion: the still picture, nothing moves. */
@media (prefers-reduced-motion: reduce) {
  .app-mascot svg :is(g, circle, path, text, rect) {
    animation: none;
  }

  .app-mascot__zz {
    opacity: 1;
  }
}
</style>
