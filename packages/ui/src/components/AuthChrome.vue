<template>
  <AuthDotGridBackground :dark="theme === 'dark'" :busy="dotsBusy" :anchor="dotsAnchor" />

  <div class="auth-chrome__topbar">
    <VMenu
      v-model="settingsMenuOpen"
      location="bottom end"
      :close-on-content-click="false"
      min-width="220"
    >
      <template #activator="{ props: menuProps }">
        <VBtn
          v-bind="menuProps"
          icon
          variant="text"
          size="small"
          color="primary"
          :aria-label="t('user.settings.menu')"
          :title="t('user.settings.menu')"
        >
          <VIcon icon="mdi-cog-outline" />
        </VBtn>
      </template>
      <VCard class="auth-chrome__settings-card">
        <ThemeLocaleSwitcher
          :theme="theme"
          :locale="locale"
          @toggle-theme="toggleTheme"
          @change-locale="onChangeLocale"
        />
      </VCard>
    </VMenu>
  </div>

  <div ref="logoWrapEl" class="auth-chrome__logo-wrap" :class="{ 'auth-chrome__logo-wrap--visible': logoVisible }">
    <!-- Both below are separate from this entrance-transition element: this
         one owns the mount/exit transform (translateY + opacity transition),
         each of them owns its own continuous per-frame magnetic transform
         (see useMagneticPointer) — combining either into one CSS transition
         would fight the rAF loop. Two different strengths (see script) so
         halo/logo visibly separate in depth instead of moving as one block.
         The PWA badge lives in AuthView now, below the card, not here. -->
    <!-- Inverted on purpose (NEO-53): the login page sits on a teal photo, not
         a plain surface, so light mode shows the WHITE wordmark (BrandLogo's
         "dark" asset) and dark mode the dark-ink one — same scheme as the PWA
         badge under the card (NEO-12). The halo stays a dark shadow in both
         themes and crossfades slowly between the two on toggle. -->
    <div ref="haloMagnetEl" class="auth-chrome__halo">
      <AuthHalo :dark="theme === 'dark'" />
    </div>
    <div ref="logoMagnetEl" class="auth-chrome__logo-magnet" :class="{ 'auth-chrome__logo-magnet--flown': logoFlies }">
      <BrandLogo
        :dark="theme !== 'dark'"
        :light-src="configStore.config.logo_url"
        :dark-src="configStore.config.logo_dark_url"
        :alt="t('user.login.logoAlt')"
        class="auth-chrome__logo"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, inject, onMounted, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import { useTheme } from "vuetify";
import { en as vuetifyEn, pl as vuetifyPl, es as vuetifyEs } from "vuetify/locale";
import { createConfigStore, useThemeStore } from "@stores";
import { loadLocaleMessages, type SupportedLocale } from "@i18n/loadLocale";
import type { ApiFetchOptions } from "@api";
import { useMagneticPointer } from "../composables/useMagneticPointer";
import ThemeLocaleSwitcher from "./ThemeLocaleSwitcher.vue";
import BrandLogo from "./BrandLogo.vue";
import AuthHalo from "./AuthHalo.vue";
import AuthDotGridBackground from "./AuthDotGridBackground.vue";
import { centeredBox, flyLogoTo, hasFlyingLogo, markLogoSettling } from "../composables/flyingLogo";

// Card no longer moves at all (see AuthView) — only the logo does, which
// floats more than the halo behind it (nearly still, "leciutko"/lightly).
const haloMagnetEl = ref<HTMLElement | null>(null);
const logoMagnetEl = ref<HTMLElement | null>(null);
useMagneticPointer(haloMagnetEl, { strength: 8, ease: 0.05 });
useMagneticPointer(logoMagnetEl, { strength: 5, ease: 0.12 });

type ApiFetchFn = (path: string, options?: ApiFetchOptions) => Promise<Response>;

const i18n = useI18n();
const { t, locale } = i18n;

const settingsMenuOpen = ref(false);
const vuetifyTheme = useTheme();
const themeStore = useThemeStore();
const theme = computed<"light" | "dark">(() => themeStore.mode);

// Vuetify's own theme instance is app-local (scoped to <v-app>/component tree) and
// doesn't know about the shared theme store, so it needs an explicit sync — same
// pattern as useLayoutState.ts. The store itself already keeps <html data-theme>
// (and every var(--pwa-*) custom property, incl. the page background) in sync.
watch(theme, (mode) => vuetifyTheme.change(mode), { immediate: true, flush: "sync" });

function toggleTheme() {
  themeStore.toggleMode();
}

const vuetifyLocales: Record<SupportedLocale, Record<string, unknown>> = {
  en: vuetifyEn,
  pl: vuetifyPl,
  mx: vuetifyEs,
};

async function onChangeLocale(lang: string) {
  const next = lang as SupportedLocale;
  await loadLocaleMessages(i18n, next, { $vuetify: vuetifyLocales[next] });
  locale.value = next;
}

const apiFetch = inject<ApiFetchFn>("neo:apiFetch")!;

const useConfigStore = createConfigStore(apiFetch);
const configStore = useConfigStore();

// autoPlay=false lets a parent (see AuthView) stage this logo's entrance
// alongside other elements instead of it firing the moment this mounts.
const {
  autoPlay = true,
  dotsBusy = false,
  dotsAnchor = null,
} = defineProps<{
  autoPlay?: boolean;
  /** A sign-in is in flight — the dot field is inhaled into the card (see AuthDotGridBackground). */
  dotsBusy?: boolean;
  /** The card the dots are inhaled into. */
  dotsAnchor?: HTMLElement | null;
}>();

// Entrance/exit choreography for the logo, mirroring AnimatedCard's
// pattern: emerges from below on mount; playExit() (called by the auth view
// on successful login, before the card itself exits and the app appears)
// reverses that, so the whole screen retracts logo → card → in that order.
const LOGO_ENTER_DURATION = 400;
const LOGO_EXIT_DURATION = 300;

const logoVisible = ref(false);
// CORE-498: the boot splash's logo is still on screen — it flies to this
// spot instead of this one fading in, so the real one stays out of sight.
const logoFlies = hasFlyingLogo();
const logoWrapEl = ref<HTMLElement | null>(null);
const WRAP_ENTER_OFFSET = 28;
const LOGO_WIDTH = 260;
const LOGO_FLIGHT_MS = 1000;
const STEP_BACK_DELAY_MS = 450;
const STEP_BACK_MS = 650;
const GROW_MS = 900;
const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function playEnter(): Promise<void> {
  if (prefersReducedMotion) {
    logoVisible.value = true;
    return;
  }
  await nextTick();
  logoVisible.value = true;
  await wait(LOGO_ENTER_DURATION);
}

onMounted(() => {
  if (autoPlay) playEnter();
});

/** The splash logo glides up to the spot above the card as the card appears (CORE-498). */
function flyLogoHome(): Promise<void> {
  const wrap = logoWrapEl.value;
  if (!logoFlies || !wrap) return Promise.resolve();
  const rect = wrap.getBoundingClientRect();
  const centreY = rect.top + rect.height / 2 - (logoVisible.value ? 0 : WRAP_ENTER_OFFSET);
  const height = (LOGO_WIDTH * 90) / 536;
  return flyLogoTo(
    { left: rect.left + (rect.width - LOGO_WIDTH) / 2, top: centreY - height / 2, width: LOGO_WIDTH },
    { ms: prefersReducedMotion ? 1 : LOGO_FLIGHT_MS },
  );
}

/** On sign-in: the logo steps back (smaller, mid-screen), then grows while the app loads. */
async function stepBackAndGrow(): Promise<void> {
  if (!logoFlies || prefersReducedMotion) return;
  // Marked first: the app layout waits for the rest period counted from here,
  // so a fast sign-in cannot start its landing flight in the middle of this one.
  markLogoSettling();
  await wait(STEP_BACK_DELAY_MS); // the card is already melting away by then
  const small = Math.min(190, window.innerWidth * 0.5);
  await flyLogoTo(centeredBox(small, 0.46), { ms: STEP_BACK_MS });
  await flyLogoTo(centeredBox(Math.min(300, window.innerWidth * 0.7), 0.46), { ms: GROW_MS });
}

async function playExit(): Promise<void> {
  if (prefersReducedMotion) return;
  logoVisible.value = false;
  void stepBackAndGrow();
  await wait(LOGO_EXIT_DURATION);
}

defineExpose({ playEnter, playExit, flyLogoHome });
</script>

<style scoped>
/* Its own translucent surface chip — without this the icon button was
   invisible against the dot field wherever a dot happened to sit behind it.
   --v-theme-surface already tracks light/dark, same var AuthCard relies on
   for its own theming. */
.auth-chrome__topbar {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 1;
  display: flex;
  align-items: center;
  padding: 2px;
  border-radius: 999px;
  /* CORE-119: the app's --glass-* material; fallbacks = the old local glass */
  background: var(--glass-sheen, none), var(--glass-surface, rgba(var(--v-theme-surface), 0.75));
  box-shadow:
    inset 0 1px 0 var(--glass-edge, transparent),
    var(--glass-rim, 0 0 transparent),
    0 1px 8px rgba(0, 0, 0, 0.12);
  -webkit-backdrop-filter: var(--glass-blur, blur(6px));
  backdrop-filter: var(--glass-blur, blur(6px));
}

.auth-chrome__settings-card {
  min-width: 220px;
  padding: 12px;
}

/* Fixed-height anchor: the logo never moves, whatever height the card below
   it animates to — it's the one stable point on the screen the layout is
   built around, not something that recenters with the content. Emerges from
   below on mount, and retracts the same way via playExit() (see script). */
.auth-chrome__logo-wrap {
  position: relative;
  z-index: 1;
  flex: none;
  height: 90px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 20px;
  margin-bottom: -11px;
  opacity: 0;
  transform: translateY(28px);
  transition: opacity 0.4s cubic-bezier(0.22, 1, 0.36, 1), transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.auth-chrome__logo-wrap--visible {
  opacity: 1;
  transform: translateY(0);
}

@media (prefers-reduced-motion: reduce) {
  .auth-chrome__logo-wrap {
    transition: none;
  }
}

/* Positions the halo (see AuthHalo) behind the logo and bleeds it past the
   wordmark's edges. First in the DOM (see template) so it paints behind its
   sibling without needing an explicit z-index; absolutely positioned so it
   takes no space in the flex layout. Own (very light) magnetic transform —
   "leciutko" — so it isn't a dead, static backdrop either. */
.auth-chrome__halo {
  position: absolute;
  inset: -30px -70px;
  pointer-events: none;
  will-change: transform;
}

/* Magnetic transform target (see useMagneticPointer in <script>) — written to
   directly every frame, so it stays free of any CSS transition of its own. */
.auth-chrome__logo-magnet {
  display: flex;
  will-change: transform;
}

.auth-chrome__logo-magnet--flown {
  visibility: hidden;
}

.auth-chrome__logo {
  width: 260px;
  height: auto;
  object-fit: contain;
}
</style>
