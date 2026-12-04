<template>
  <main class="julio">
    <section class="julio-hero">
      <div class="page-container julio-hero__grid">
        <div class="julio-hero__copy">
          <p class="home-eyebrow">{{ c.doc }}</p>
          <h1 class="julio-h1">{{ c.h1 }}</h1>
          <p class="home-sub">{{ c.lead }}</p>
          <ul class="julio-meta">
            <li v-for="m in c.meta" :key="m">{{ m }}</li>
          </ul>
        </div>
        <JulioHero3D :lang="lang" :title="c.order.title" :steps="c.order.steps" fallback-src="/images/julio/shot-order.jpg" />
      </div>
    </section>

    <section v-reveal class="home-section julio-reveal">
      <div class="page-container">
        <h2 class="home-heading">{{ c.roadmap.title }}</h2>
        <p class="home-sub">{{ c.roadmap.lead }}</p>
        <div class="julio-phases">
          <article v-for="(p, idx) in c.roadmap.phases" :key="p.title" class="julio-phase" :class="{ 'julio-phase--later': p.later }">
            <span class="julio-phase__num" aria-hidden="true">{{ idx + 1 }}</span>
            <span v-if="p.when" class="julio-phase__chip">✓ {{ p.when }}</span>
            <h3 class="julio-phase__title">{{ p.title }}</h3>
            <ul class="julio-list">
              <li v-for="i in p.items" :key="i">{{ i }}</li>
            </ul>
          </article>
        </div>
      </div>
    </section>

    <section v-reveal class="home-section julio-alt julio-reveal">
      <div class="page-container">
        <h2 class="home-heading julio-modules-title">{{ c.modules.title }}</h2>
        <p class="home-sub">{{ c.modules.lead }}</p>
        <div class="julio-slider-bar">
          <div class="julio-tabs" role="tablist">
            <button
              v-for="f in filters"
              :key="f"
              type="button"
              role="tab"
              class="julio-tab"
              :class="{ 'is-active': filter === f }"
              :aria-selected="filter === f"
              @click="setFilter(f)"
            >
              {{ f === "all" ? c.modules.controls.all : c.modules.status[f] }}
              <span class="julio-tab__n">{{ countFor(f) }}</span>
            </button>
          </div>
          <div class="julio-arrows">
            <button type="button" class="julio-arrow" :aria-label="c.modules.controls.prev" @click="slide(-1)">‹</button>
            <button type="button" class="julio-arrow" :aria-label="c.modules.controls.next" @click="slide(1)">›</button>
          </div>
        </div>
        <div ref="track" class="julio-slider" tabindex="0">
          <article
            v-for="m in visibleModules"
            :key="m.name"
            class="julio-slide julio-slide--wide"
            :class="[`julio-slide--${m.status}`, { 'julio-slide--noimg': !m.image }]"
          >
            <div v-if="m.image" class="julio-slide__art">
              <img class="julio-slide__img" :src="imgSrc(m.image)" :alt="m.name" loading="lazy" />
            </div>
            <div class="julio-slide__body">
              <span class="julio-pill" :class="`julio-pill--${m.status}`">{{ c.modules.status[m.status] }}</span>
              <h3 class="julio-slide__title">{{ m.name }}</h3>
              <p class="julio-slide__text">{{ m.text }}</p>
              <ul v-if="m.bullets?.length" class="julio-list">
                <li v-for="b in m.bullets" :key="b">{{ b }}</li>
              </ul>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section v-reveal class="home-section julio-security julio-reveal">
      <div class="page-container">
        <h2 class="home-heading">{{ c.security.title }}</h2>
        <p class="home-sub">{{ c.security.lead }}</p>
        <div class="julio-security__grid">
          <article v-for="i in c.security.items" :key="i.name" class="julio-security__card">
            <img class="julio-security__img" :src="imgSrc(i.image)" alt="" loading="lazy" />
            <h3 class="julio-h3">{{ i.name }}</h3>
            <p>{{ i.text }}</p>
          </article>
        </div>
      </div>
    </section>

    <section v-reveal class="home-section julio-reveal">
      <div class="page-container">
        <h2 class="home-heading">{{ c.tenancy.title }}</h2>
        <p class="home-sub">{{ c.tenancy.lead }}</p>
        <div class="julio-splits">
          <article v-for="(i, idx) in c.tenancy.items" :key="i.name" v-reveal class="julio-split julio-reveal" :class="{ 'julio-split--flip': idx % 2 === 1 }">
            <img class="julio-split__img" :src="imgSrc(i.image)" alt="" loading="lazy" />
            <div class="julio-split__body">
              <h3 class="julio-h3">{{ i.name }}</h3>
              <p>{{ i.text }}</p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section v-reveal class="home-section julio-alt julio-reveal">
      <div class="page-container">
        <h2 class="home-heading">{{ c.billing.title }}</h2>
        <p class="home-sub">{{ c.billing.lead }}</p>
        <ol class="julio-flow">
          <li v-for="(i, idx) in c.billing.items" :key="i.name" class="julio-flow__step">
            <span class="julio-flow__num" aria-hidden="true">{{ idx + 1 }}</span>
            <h3 class="julio-h3">{{ i.name }}</h3>
            <p>{{ i.text }}</p>
          </li>
        </ol>
      </div>
    </section>

    <section v-reveal class="home-section julio-alt julio-reveal">
      <div class="page-container">
        <h2 class="home-heading">{{ c.compliance.title }}</h2>
        <p class="home-sub">{{ c.compliance.lead }}</p>
        <div class="julio-track">
          <article class="julio-track__now">
            <h3 class="julio-h3">{{ c.compliance.nowLabel }}</h3>
            <ul class="julio-list">
              <li v-for="i in c.compliance.now" :key="i">{{ i }}</li>
            </ul>
          </article>
          <span class="julio-track__arrow" aria-hidden="true">→</span>
          <article class="julio-track__next">
            <h3 class="julio-h3">{{ c.compliance.nextLabel }}</h3>
            <ul class="julio-list">
              <li v-for="i in c.compliance.next" :key="i">{{ i }}</li>
            </ul>
          </article>
        </div>
        <p class="julio-dpa">{{ c.compliance.dpa }}</p>
      </div>
    </section>

    <section v-reveal class="home-section julio-reveal">
      <div class="page-container">
        <h2 class="home-heading">{{ c.next.title }}</h2>
        <p class="julio-lead">{{ c.next.lead }}</p>
        <ol class="julio-stepper">
          <li v-for="(i, idx) in c.next.items" :key="i.name" class="julio-stepper__step">
            <img class="julio-stepper__img" :src="imgSrc(i.image)" alt="" loading="lazy" />
            <span class="julio-stepper__dot" aria-hidden="true">{{ idx + 1 }}</span>
            <h3>{{ i.name }}</h3>
            <p>{{ i.text }}</p>
          </li>
        </ol>
        <p class="julio-foot">{{ c.foot }}</p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { Directive } from "vue";
import { useHead } from "@unhead/vue";
import JulioHero3D from "../components/JulioHero3D.vue";
import { useWebsiteLocale } from "../composables/useWebsiteLocale";
import { julioContent } from "../config/julioContent";
import type { JulioLang, JulioModule } from "../config/julioContent";

// The page follows the site header's language switcher: Spanish for the MX locale, English otherwise.
const { locale } = useWebsiteLocale();
const lang = computed<JulioLang>(() => (locale.value === "mx" ? "es" : "en"));
const c = computed(() => julioContent[lang.value]);

// Keys ending in .svg are animated graphics served as-is; any other key is a JPEG screenshot.
function imgSrc(key: string | null | undefined): string {
  if (!key) return "";
  return `/images/julio/${key.endsWith(".svg") ? key : `${key}.jpg`}`;
}

// Fade-in on scroll. Without IntersectionObserver, or with reduced motion, content is visible at once.
const vReveal: Directive<HTMLElement> = {
  mounted(el) {
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof IntersectionObserver === "undefined" || reduce) {
      el.classList.add("is-visible");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
  },
};
type ModuleFilter = "all" | JulioModule["status"];
const filters: ModuleFilter[] = ["all", "live", "build", "plan"];
const filter = ref<ModuleFilter>("all");
const track = ref<HTMLElement | null>(null);
const visibleModules = computed(() =>
  c.value.modules.list.filter((m) => filter.value === "all" || m.status === filter.value),
);
function countFor(f: ModuleFilter): number {
  return c.value.modules.list.filter((m) => f === "all" || m.status === f).length;
}
function setFilter(f: ModuleFilter): void {
  filter.value = f;
  if (track.value) track.value.scrollLeft = 0;
}
function slide(dir: 1 | -1): void {
  const el = track.value;
  if (el && typeof el.scrollBy === "function") {
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  }
}

// Private proposal: reachable by link only, kept out of search and the nav.
useHead({
  title: computed(() => c.value.doc),
  meta: [{ name: "robots", content: "noindex,nofollow" }],
});
</script>

<style scoped>
.julio {
  color: var(--website-text);
  background: var(--website-bg);
  font-family: var(--website-font-sans);
  overflow-x: hidden;
}
.julio-hero {
  padding: 3rem 0 2rem;
  background: linear-gradient(180deg, var(--website-surface-container, #f3f7f6) 0%, var(--website-bg) 100%);
}
.julio-hero__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 2rem;
  align-items: center;
}
.julio-h1 {
  font-size: clamp(2rem, 4.2vw, 3.2rem);
  line-height: 1.1;
  margin: 0.5rem 0 1rem;
  text-wrap: balance;
}
.julio-meta {
  list-style: none;
  padding: 0;
  margin: 1.25rem 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.julio-meta li {
  font-size: 0.85rem;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--website-icon-bg);
  color: var(--website-primary-hover);
}
.julio-alt {
  background: var(--website-surface-container, #f3f7f6);
}
.julio-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 1rem;
  margin-top: 2rem;
}
.julio-grid--two {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
}
.julio-card {
  min-width: 0;
  padding: 1.25rem;
  background: var(--website-bg);
  border: 1px solid var(--website-border);
  border-radius: var(--website-card-radius);
  box-shadow: var(--website-shadow-sm);
}
.julio-h3 {
  font-size: 1.1rem;
  margin: 0.25rem 0 0.5rem;
}
.julio-list {
  padding-left: 1.1rem;
  margin: 0.5rem 0 0;
}
.julio-list li {
  margin: 0.25rem 0;
}
.julio-evidence {
  margin-top: 0.75rem;
  font-size: 0.82rem;
  color: var(--website-text-secondary);
}
.julio-dpa {
  margin-top: 1.5rem;
}
.julio-pill {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--website-icon-bg);
  color: var(--website-primary-hover);
}
.julio-pill--build {
  background: #fff3d6;
  color: #7a5200;
}
.julio-pill--plan {
  background: #e8eaee;
  color: #444a55;
}
.julio-modules-title {
  font-size: clamp(2.25rem, 5vw, 3.5rem);
  line-height: 1.05;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.julio-slider-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 2.5rem;
}
.julio-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  min-width: 0;
}
.julio-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  font: inherit;
  font-weight: 600;
  color: var(--website-text-secondary);
  background: var(--website-bg);
  border: 1px solid var(--website-border);
  border-radius: 999px;
  cursor: pointer;
  transition: background 0.2s, color 0.2s, border-color 0.2s;
}
.julio-tab.is-active {
  color: #fff;
  background: var(--website-primary);
  border-color: var(--website-primary);
}
.julio-tab__n {
  font-size: 0.75rem;
  opacity: 0.8;
}
.julio-arrows {
  display: flex;
  gap: 0.5rem;
}
.julio-arrow {
  width: 44px;
  height: 44px;
  font-size: 1.6rem;
  line-height: 1;
  color: var(--website-primary);
  background: var(--website-bg);
  border: 1px solid var(--website-border);
  border-radius: 50%;
  cursor: pointer;
}
.julio-slider {
  display: flex;
  gap: 1rem;
  margin-top: 1.25rem;
  padding: 0.25rem 0 1rem;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: thin;
}
.julio-slide {
  flex: 0 0 min(94%, 1100px);
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  align-items: stretch;
  gap: clamp(1.25rem, 3vw, 2.5rem);
  padding: clamp(1rem, 2.5vw, 2rem);
  scroll-snap-align: center;
  background: var(--website-bg);
  border: 1px solid var(--website-border);
  border-top: 4px solid var(--website-primary);
  border-radius: calc(var(--website-card-radius) * 1.5);
  box-shadow: var(--website-shadow-md);
}
.julio-slide--noimg {
  grid-template-columns: minmax(0, 1fr);
}
.julio-slide__art {
  display: flex;
  align-items: center;
  min-width: 0;
  padding: clamp(0.75rem, 2vw, 1.5rem);
  border-radius: var(--website-card-radius);
  background: linear-gradient(135deg, var(--website-surface-container, #f3f7f6), var(--website-bg));
}
.julio-slide__body {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 0.9rem;
  min-width: 0;
}
.julio-slide--build {
  border-top-color: #e0a100;
}
.julio-slide--plan {
  border-top-color: #9aa1ad;
  border-style: dashed;
  border-top-style: solid;
}
.julio-slide__title {
  margin: 0;
  font-size: clamp(1.5rem, 2.4vw, 1.9rem);
  line-height: 1.15;
  text-wrap: balance;
}
.julio-slide__text {
  margin: 0;
  font-size: 1rem;
}
.julio-slide .julio-evidence {
  margin-top: auto;
}
.julio-slide__img {
  width: 100%;
  height: auto;
  border-radius: var(--website-card-radius);
  box-shadow: var(--website-shadow-md);
}
.julio-security__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  gap: 1.25rem;
  margin-top: 2rem;
}
.julio-security__card {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  min-width: 0;
  padding: 0 0 1.25rem;
  overflow: hidden;
  background: var(--website-bg);
  border: 1px solid var(--website-border);
  border-radius: calc(var(--website-card-radius) * 1.25);
  box-shadow: var(--website-shadow-sm);
}
.julio-security__card h3,
.julio-security__card p {
  margin: 0;
  padding: 0 1.25rem;
}
.julio-security__img {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  margin-bottom: 0.4rem;
  object-fit: cover;
  border-radius: 0;
}
.julio-slide .julio-list {
  margin: 0;
}
.julio-phases {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 1rem;
  margin-top: 2rem;
}
.julio-phase {
  position: relative;
  min-width: 0;
  overflow: hidden;
  padding: 1.75rem 1.5rem 1.5rem;
  border-radius: var(--website-card-radius);
  background: var(--website-primary);
  color: #fff;
  box-shadow: var(--website-shadow-md);
}
.julio-phase--later {
  background: transparent;
  color: var(--website-text-secondary);
  border: 2px dashed var(--website-border);
  box-shadow: none;
  opacity: 0.75;
}
.julio-phase__num {
  position: absolute;
  top: -0.5rem;
  right: 1rem;
  font-size: 5.5rem;
  font-weight: 800;
  line-height: 1;
  opacity: 0.18;
  pointer-events: none;
}
.julio-phase__chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 4px 12px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
}
.julio-phase--later .julio-phase__chip {
  background: var(--website-surface-container, #f3f7f6);
}
.julio-phase__title {
  margin: 1rem 0 0.5rem;
  font-size: 1.35rem;
  line-height: 1.2;
}
.julio-phase .julio-list {
  margin-top: 0.75rem;
}
.julio-reveal {
  transition: opacity 0.6s ease, transform 0.6s ease;
}
.julio-reveal:not(.is-visible) {
  opacity: 0;
  transform: translateY(24px);
}
.julio-splits {
  display: grid;
  gap: 2rem;
  margin-top: 2rem;
}
.julio-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(1.25rem, 3vw, 3rem);
}
.julio-split--flip .julio-split__img {
  order: 2;
}
.julio-split__img {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: calc(var(--website-card-radius) * 1.25);
  box-shadow: var(--website-shadow-md);
}
.julio-split__body p {
  margin: 0;
}
.julio-flow {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 1.5rem;
  margin: 2.5rem 0 0;
  padding: 0;
  list-style: none;
}
.julio-flow__step {
  position: relative;
  min-width: 0;
  padding: 2rem 1.25rem 1.25rem;
  background: var(--website-bg);
  border: 1px solid var(--website-border);
  border-radius: var(--website-card-radius);
  box-shadow: var(--website-shadow-sm);
}
.julio-flow__step:not(:last-child)::after {
  content: "";
  position: absolute;
  top: 0;
  left: 100%;
  width: 1.5rem;
  border-top: 2px dashed var(--website-primary);
}
.julio-flow__num {
  position: absolute;
  top: -20px;
  left: 1.25rem;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  font-weight: 800;
  color: #fff;
  background: var(--website-primary);
  border-radius: 50%;
}
.julio-flow__step p {
  margin: 0;
}
.julio-track {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: stretch;
  gap: 1rem;
  margin-top: 2rem;
}
.julio-track__now,
.julio-track__next {
  min-width: 0;
  padding: 1.5rem;
  border-radius: var(--website-card-radius);
}
.julio-track__now {
  color: #fff;
  background: var(--website-primary);
  box-shadow: var(--website-shadow-md);
}
.julio-track__next {
  background: transparent;
  border: 2px dashed var(--website-border);
}
.julio-track__arrow {
  align-self: center;
  font-size: 2rem;
  color: var(--website-primary);
}
.julio-lead {
  max-width: 60ch;
  margin: 0.75rem 0 0;
  color: var(--website-text-muted, inherit);
}
.julio-stepper {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 1.5rem;
  margin: 2rem 0 0;
  padding: 0;
  list-style: none;
}
.julio-stepper__step {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  padding: 1rem 1rem 1.5rem;
  background: var(--website-surface, #fff);
  border: 1px solid var(--website-border);
  border-radius: var(--website-card-radius);
  box-shadow: var(--website-shadow-sm);
}
.julio-stepper__step:not(:last-child)::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 100%;
  width: 1.5rem;
  border-top: 2px dashed var(--website-primary);
}
.julio-stepper__img {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: var(--website-card-radius);
}
.julio-stepper__step h3,
.julio-stepper__step p {
  margin: 0;
}
.julio-stepper__dot {
  position: absolute;
  top: 0.5rem;
  left: 0.5rem;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  font-weight: 800;
  color: #fff;
  background: var(--website-primary);
  border-radius: 50%;
}
@media (prefers-reduced-motion: reduce) {
  .julio-reveal {
    transition: none;
  }
}
.julio-foot {
  margin-top: 2rem;
  font-size: 0.85rem;
  color: var(--website-text-secondary);
}
@media (max-width: 800px) {
  .julio-hero__grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .julio-slide,
  .julio-split,
  .julio-track {
    grid-template-columns: minmax(0, 1fr);
  }
  .julio-split--flip .julio-split__img {
    order: 0;
  }
  .julio-track__arrow {
    transform: rotate(90deg);
    justify-self: center;
  }
  .julio-flow__step::after,
  .julio-stepper__step::after {
    display: none;
  }
}
</style>
