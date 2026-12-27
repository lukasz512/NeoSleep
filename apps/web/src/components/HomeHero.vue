<template>
  <section ref="root" class="home-hero" :class="{ 'home-hero--static': reduced, 'home-hero--intro-gone': introGone, 'home-hero--glass-on': glassOn }">
    <div class="home-hero__stage">
      <div class="home-hero__bg" aria-hidden="true" />

      <div class="home-hero__arch" aria-hidden="true">
        <img :src="config.imageSrc" alt="" class="home-hero__photo home-hero__photo--night" fetchpriority="high" />
        <img :src="config.imageSrcAfter" alt="" class="home-hero__photo home-hero__photo--day" />
        <div class="home-hero__shade" />
      </div>

      <div class="home-hero__content home-hero__content--intro">
        <h1 class="home-hero__title">
          <span class="home-hero__line home-hero__line--1">{{ t("website.hero.titleLine1") }}</span>
          <span class="home-hero__line home-hero__line--2">{{ t("website.hero.titleLine2") }}</span>
        </h1>
        <div class="home-hero__accent" aria-hidden="true" />
        <p class="home-hero__subtitle">{{ t("website.hero.subtitle") }}</p>
        <div class="home-hero__ctas home-hero__ctas--intro">
          <a :href="config.ctaPrimary.href" class="home-btn home-btn--primary">
            {{ t(config.ctaPrimary.labelKey) }}<span class="home-btn__arrow" aria-hidden="true">→</span>
          </a>
          <a :href="config.ctaSecondary.href" class="home-btn home-btn--secondary">
            {{ t(config.ctaSecondary.labelKey) }}
          </a>
        </div>
      </div>

      <div class="home-hero__glass">
        <p class="home-hero__glass-text">{{ t("website.hero.titleLine2") }}</p>
        <a :href="config.ctaPrimary.href" class="home-btn home-btn--primary">
          {{ t(config.ctaPrimary.labelKey) }}<span class="home-btn__arrow" aria-hidden="true">→</span>
        </a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { heroConfig as config } from "../config/websiteContent";

const { t } = useI18n();
const root = ref<HTMLElement | null>(null);
const reduced = ref(false);
const introGone = ref(false);
const glassOn = ref(false);
let raf = 0;

// Scroll progress 0..1 through the pinned hero, written as a CSS variable.
function update(): void {
  raf = 0;
  const el = root.value;
  if (!el) return;
  const stage = el.firstElementChild as HTMLElement | null;
  const span = el.offsetHeight - (stage?.offsetHeight ?? window.innerHeight);
  const p = span > 0 ? Math.min(1, Math.max(0, -el.getBoundingClientRect().top / span)) : 0;
  el.style.setProperty("--p", p.toFixed(4));
  introGone.value = p > 0.3;
  glassOn.value = p > 0.82;
}
function onScroll(): void {
  if (!raf) raf = requestAnimationFrame(update);
}

onMounted(() => {
  reduced.value = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (reduced.value) return;
  update();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
});
onBeforeUnmount(() => {
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("resize", onScroll);
  if (raf) cancelAnimationFrame(raf);
});
</script>

<style lang="scss" scoped>
$ease: cubic-bezier(0.16, 1, 0.3, 1);
$phi: 1.618;

.home-hero {
  --p: 0;
  /* e = remaining arch (1 → 0), d = day reveal (0 → 1), t = text fade-out */
  --e: calc(1 - min(1, var(--p) * 1.5));
  --d: clamp(0, calc((var(--p) - 0.3) * 1.9), 1);
  --t: clamp(0, calc(1 - var(--p) * 3.2), 1);
  --g: clamp(0, calc((var(--p) - 0.82) * 6), 1);
  position: relative;
  height: 260svh;
  background: #08121b;
  color: #fff;
}
@mixin static-layout {
  height: auto;
  --e: 1; --d: 0; --t: 1; --g: 0;
}
.home-hero--static { @include static-layout; }
@media (prefers-reduced-motion: reduce) { .home-hero { @include static-layout; } }

.home-hero__stage {
  position: sticky;
  top: var(--website-header-height, 72px);
  height: calc(100svh - var(--website-header-height, 72px));
  overflow: hidden;
}
.home-hero--static .home-hero__stage,
.home-hero--static.home-hero .home-hero__stage { position: relative; min-height: calc(100svh - var(--website-header-height, 72px)); }

.home-hero__bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(60% 50% at 70% 40%, rgba(40, 110, 130, 0.28), transparent 70%),
    linear-gradient(180deg, #08121b, #0d1f2b);
}

/* The arch: a window onto the night, opening to full bleed as you scroll */
.home-hero__arch {
  position: absolute;
  inset: 0;
  clip-path: inset(
    calc(7svh * var(--e))
    calc(7vw * var(--e))
    calc(7svh * var(--e))
    calc(46vw * var(--e))
    round calc(22vw * var(--e)) calc(22vw * var(--e)) calc(1.5rem * var(--e)) calc(1.5rem * var(--e))
  );
}
.home-hero__photo {
  position: absolute;
  inset: -4%;
  width: 108%;
  height: 108%;
  object-fit: cover;
  transform: scale(calc(1.12 - var(--p) * 0.12));
  will-change: transform, opacity;
}
.home-hero__photo--night {
  object-position: 70% 40%;
  filter: brightness(0.62) saturate(0.7) hue-rotate(-12deg) contrast(1.08);
}
.home-hero__photo--day {
  object-position: 50% 30%;
  /* A light sweep, not a cross-fade: two different compositions must never overlap broadly */
  --w: calc(var(--d) * 135 - 20);
  -webkit-mask-image: linear-gradient(100deg, #000 calc(var(--w) * 1%), transparent calc(var(--w) * 1% + 5%));
  mask-image: linear-gradient(100deg, #000 calc(var(--w) * 1%), transparent calc(var(--w) * 1% + 5%));
}
.home-hero__shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(8, 18, 27, 0.55), transparent 55%),
              linear-gradient(0deg, rgba(8, 18, 27, calc(0.55 - var(--d) * 0.25)), transparent 40%);
}

/* Intro copy, left column at the golden-ratio split */
.home-hero__content {
  position: absolute;
  left: clamp(1.5rem, 6vw, 6rem);
  top: 50%;
  width: min(38vw, 34rem);
  transform: translateY(calc(-50% - (1 - var(--t)) * 3rem));
  opacity: var(--t);
  pointer-events: none;
}
.home-hero__content > * { pointer-events: auto; }
.home-hero--intro-gone .home-hero__content { visibility: hidden; }
.home-hero__title { margin: 0; font-weight: 300; line-height: 1.04; letter-spacing: -0.02em; }
.home-hero__line {
  display: block;
  font-size: clamp(2.5rem, 4.6vw, 4.75rem);
  overflow: hidden;
  animation: hero-rise 1.1s $ease both;
}
.home-hero__line--2 { font-style: italic; animation-delay: 0.14s; color: #bfe4ea; }
.home-hero__accent {
  height: 2px;
  width: 4.5rem;
  margin: 1.75rem 0;
  background: #5fd0d6;
  transform-origin: left;
  animation: hero-draw 1s 0.5s $ease both;
}
.home-hero__subtitle {
  margin: 0 0 2rem;
  max-width: 26rem;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.78);
  animation: hero-rise 1s 0.35s $ease both;
}
.home-hero__ctas { display: flex; flex-wrap: wrap; gap: 0.75rem; animation: hero-rise 1s 0.5s $ease both; }

.home-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 3rem;
  padding: 0 1.5rem;
  border-radius: 999px;
  font-size: 0.9375rem;
  font-weight: 500;
  text-decoration: none;
  transition: transform 0.4s $ease, background 0.3s;
}
.home-btn--primary { background: #fff; color: #08121b; }
.home-btn--primary:hover { transform: translateY(-2px); }
.home-btn--secondary { color: #fff; border: 1px solid rgba(255, 255, 255, 0.4); }
.home-btn--secondary:hover { background: rgba(255, 255, 255, 0.1); }
.home-btn__arrow { transition: transform 0.4s $ease; }
.home-btn:hover .home-btn__arrow { transform: translateX(4px); }

/* Closing glass card, after the room has filled with morning light */
.home-hero__glass {
  position: absolute;
  left: 50%;
  bottom: clamp(1.5rem, 8svh, 5rem);
  display: flex;
  align-items: center;
  gap: 2rem;
  padding: 1.25rem 1.5rem 1.25rem 2rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.35);
  backdrop-filter: blur(22px) saturate(1.4);
  -webkit-backdrop-filter: blur(22px) saturate(1.4);
  opacity: var(--g);
  transform: translate(-50%, calc((1 - var(--g)) * 1.5rem));
  pointer-events: none;
  visibility: hidden;
}
.home-hero--glass-on .home-hero__glass { visibility: visible; }
.home-hero__glass-text { margin: 0; font-size: 1.25rem; font-style: italic; font-weight: 300; }
.home-hero--glass-on .home-hero__glass .home-btn { pointer-events: auto; }

@keyframes hero-rise {
  from { opacity: 0; transform: translateY(1.5rem); }
  to   { opacity: 1; transform: none; }
}
@keyframes hero-draw {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}

@media (max-width: 960px) {
  .home-hero__arch {
    clip-path: inset(
      calc(34svh * var(--e)) calc(14vw * var(--e)) calc(6svh * var(--e)) calc(14vw * var(--e))
      round calc(36vw * var(--e)) calc(36vw * var(--e)) calc(1.5rem * var(--e)) calc(1.5rem * var(--e))
    );
  }
  .home-hero__content { width: auto; right: 1.5rem; top: 6svh; transform: translateY(calc(-1 * (1 - var(--t)) * 3rem)); }
  .home-hero__photo--night { object-position: 90% 45%; }
  .home-hero__photo--day { object-position: 47% 30%; }
  .home-hero__line { font-size: clamp(2.1rem, 9vw, 3rem); }
  .home-hero__accent { margin: 1rem 0; }
  .home-hero__subtitle { display: none; }
  .home-hero__ctas--intro .home-btn--secondary { display: none; }
  .home-hero__glass { width: calc(100% - 3rem); justify-content: space-between; gap: 1rem; padding: 0.75rem 0.75rem 0.75rem 1.25rem; }
  .home-hero__glass-text { font-size: 1rem; }
}

@media (prefers-reduced-motion: reduce) {
  .home-hero__line, .home-hero__accent, .home-hero__subtitle, .home-hero__ctas { animation: none; }
}
.home-hero--static .home-hero__glass { display: none; }
@media (prefers-reduced-motion: reduce) { .home-hero__stage { position: relative; } .home-hero__glass { display: none; } }
</style>
