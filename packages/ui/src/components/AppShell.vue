<template>
  <!-- VAppBar registers with Vuetify's layout system before VNavigationDrawer
       so it claims the full top-of-viewport width; the drawer then registers
       below it, on the left, rather than the app-bar being squeezed to the
       right of a full-height drawer. -->
  <VAppBar
    flat
    :border="false"
    :height="mobile ? 56 : 64"
    class="app-shell__bar"
    :class="enterClass"
    :style="{ '--app-shell-enter-order': 0 }"
  >
    <!-- NEO-55: no hamburger — on mobile every module is reachable from the
         bottom bar (+ its "More" sheet), so the bar's leading edge is left to
         the app: the logo on desktop, a back arrow on mobile detail views. -->
    <template #prepend>
      <div class="app-shell__bar-start">
        <slot name="app-bar-start" :mobile="mobile" />
      </div>
    </template>

    <VAppBarTitle class="app-shell__title">
      <slot name="app-bar-title" :mobile="mobile" />
    </VAppBarTitle>

    <template #append>
      <div class="app-shell__bar-end">
        <slot name="app-bar-actions" :mobile="mobile" />
      </div>
    </template>
  </VAppBar>

  <!-- Desktop only: the permanent, rail-collapsible side menu. Mobile has no
       drawer at all any more — its navigation is the bottom bar. -->
  <VNavigationDrawer
    v-if="!mobile"
    :model-value="true"
    permanent
    :rail="railCollapsed"
    :width="width"
    :rail-width="railWidth"
    :aria-label="menuLabel"
    class="app-shell__nav"
    :class="enterClass"
    :style="{ '--app-shell-enter-order': 1 }"
  >
    <slot name="nav" />

    <template #append>
      <div class="app-shell__nav-footer">
        <slot name="drawer-footer" />
      </div>
    </template>
  </VNavigationDrawer>

  <VMain
    class="app-shell__main"
    :class="{
      'app-shell__main--inset': !mobile,
      'app-shell__main--sheet': sheet && !mobile,
      'app-shell__main--bottom-nav-space': mobile && showBottomNav,
      'app-shell__main--mobile-corners': mobile,
      ...enterClass,
    }"
    :style="{ '--app-shell-enter-order': 2 }"
  >
    <slot />
  </VMain>

  <!-- CORE-629: content scrolling under the floating pill fades into a blur
       instead of running sharp to the screen edge. -->
  <div v-if="mobile && showBottomNav" class="app-shell__bottom-fade" aria-hidden="true" />

  <!-- NEO-161: a floating glass pill; "More" opens the other modules in a
       second capsule above it (the same button becomes "Close"). -->
  <MobileNavPanel
    v-if="mobile && showBottomNav"
    :items="navItems"
    :primary-count="BOTTOM_NAV_ITEM_COUNT"
    :show-labels="bottomNavShowLabels"
    :aria-label="menuLabel"
    :more-label="moreLabel"
    :close-label="closeLabel"
    class="app-shell__bottom-nav"
    :class="enterClass"
    :style="{ '--app-shell-enter-order': 3 }"
  >
    <template #icon="{ item }">
      <slot name="nav-icon" :item="item" />
    </template>
  </MobileNavPanel>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import { whenLogoLanded } from "../composables/flyingLogo";
import { useDisplay } from "vuetify";
import MobileNavPanel from "./MobileNavPanel.vue";

export interface AppShellNavItem {
  path: string;
  label: string;
  /** Opaque identifier apps can use to resolve an icon in the #nav-icon slot — AppShell doesn't interpret it. */
  name?: string;
}

const BOTTOM_NAV_ITEM_COUNT = 4;

/**
 * Shared responsive app shell (packages/ui) — the structural chrome only:
 * a full-width VAppBar, a permanent rail-collapsible VNavigationDrawer on
 * desktop, and on mobile (`useDisplay().mobile`) no drawer at all but a
 * bottom nav bar (MobileNavPanel, built from the shared MobileBottomNavItem,
 * same feel as apps/web's) with the first 4 nav items plus a "More" tab that
 * expands the bar into a grid of every module (NEO-55 — one visible
 * navigation, no hamburger), and a VMain for routed content.
 *
 * Deliberately has no knowledge of roles, auth, theming, or branding — those
 * are app-specific concerns supplied via slots (app-bar-start, app-bar-title,
 * app-bar-actions, nav, drawer-footer) so apps/pwa can plug in its own content. Only apps/pwa
 * consumes AppShell today — apps/web has its own DefaultHeader, built on the
 * separately-exported MobileNavDrawer instead, since apps/web doesn't use
 * Vuetify anywhere else.
 */
const props = withDefaults(
  defineProps<{
    /** Desktop rail (icon-only collapsed) mode. Ignored on mobile. */
    railCollapsed?: boolean;
    /** Nav items — the mobile bottom bar shows the first 4, the rest go under "More". */
    navItems?: AppShellNavItem[];
    showBottomNav?: boolean;
    /** Show text labels under the bottom-nav icons (apps/web keeps them icon-only). */
    bottomNavShowLabels?: boolean;
    menuLabel?: string;
    /** Label of the bottom bar's "More" tab. */
    moreLabel?: string;
    /** Label of the "More" tab while expanded (it closes the grid). */
    closeLabel?: string;
    width?: number;
    railWidth?: number;
    /**
     * Desktop: the routed content is a separate sheet lying on the chrome,
     * inset by --app-shell-sheet-gap on the right (the app draws the sheet
     * itself; the shell only moves its fixed corner masks to match and adds
     * the top-right one).
     */
    sheet?: boolean;
  }>(),
  {
    railCollapsed: false,
    navItems: () => [],
    showBottomNav: true,
    bottomNavShowLabels: false,
    menuLabel: "Menu",
    moreLabel: "More",
    closeLabel: "Close",
    width: 220,
    railWidth: 56,
    sheet: false,
  },
);

const { mobile } = useDisplay();
// One-time entrance, played whenever this shell first mounts (i.e. right
// after the auth screen's own exit sequence, see AuthView.vue): the parts
// appear one after another, top to bottom — app bar, drawer, main content,
// mobile bottom nav — each out of nothing, rising slightly from below. The
// order/stagger itself lives in CSS (--app-shell-enter-order in the template,
// see .app-shell__enter), so this only flips one flag.
// Once it has played, the entrance classes are dropped entirely, so their
// transition shorthand stops overriding Vuetify's own drawer/app-bar
// transitions (rail collapse, mobile drawer slide) for the rest of the session.
type EnterPhase = "hidden" | "entering" | "done";
const enterPhase = ref<EnterPhase>("hidden");
const enterClass = computed(() => ({
  "app-shell__enter": enterPhase.value !== "done",
  "app-shell__enter--visible": enterPhase.value === "entering",
}));
// Last part's delay (order 3 x 110ms) + its 750ms translate, plus a margin.
const ENTER_TOTAL_DURATION = 1150;

// CORE-510: while the logo is still flying to the app bar's corner, the app appears only
// after it has landed there, so the logo is already home when things show up.
const LOGO_HOLD_CAP_MS = 4000;

onMounted(async () => {
  // A frame first: the layout above marks the flight in its own mounted hook, after this one.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await whenLogoLanded(LOGO_HOLD_CAP_MS);
  // Two frames, so the hidden starting state is painted first — flipping the
  // flag in the same frame the DOM was inserted would skip the transition.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      enterPhase.value = "entering";
      window.setTimeout(() => (enterPhase.value = "done"), ENTER_TOTAL_DURATION);
    }),
  );
});
</script>

<style scoped>
/* Entrance only (see `entered` in <script>) — staggered top to bottom by
   --app-shell-enter-order, each part fading up from 14px below. Fast at the
   start, a long smooth settle at the end (expo-out). Uses the standalone
   `translate` property, not `transform`, so it composes with the transforms
   Vuetify itself writes on the app bar/drawer instead of fighting them. */
.app-shell__enter {
  --app-shell-enter-delay: calc(var(--app-shell-enter-order, 0) * 110ms);
  opacity: 0;
  translate: 0 14px;
  transition:
    opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1) var(--app-shell-enter-delay),
    translate 0.75s cubic-bezier(0.16, 1, 0.3, 1) var(--app-shell-enter-delay);
}

.app-shell__enter--visible {
  opacity: 1;
  translate: 0 0;
}

@media (prefers-reduced-motion: reduce) {
  .app-shell__enter {
    translate: none;
    transition: none;
  }
}

/* Bar + drawer read as one continuous chrome frame (same fill, no dividing
   lines) with the routed content set into it as an inset card, instead of two
   hard-bordered strips. The fill is a CSS variable (not a Vuetify `color`
   prop) so the app can derive it from the tenant's runtime primary colour;
   default is the theme's surface-container-low. Vuetify gives a left drawer a
   thin border-right by default; the bar's own border is off via :border. */
.app-shell__bar,
.app-shell__nav {
  --app-shell-chrome-fill: var(--app-shell-chrome, rgb(var(--v-theme-surface-container-low)));
  background: var(--app-shell-chrome-fill);
}
.app-shell__nav {
  border: none;
}

/* The card's rounded top-left corner. Page scroll is on the window (views such
   as ResourcesView read window.scrollY), so rounding the content itself would
   scroll the corner away under the fixed bar. Instead a fixed, chrome-colored
   mask sits exactly where the bar meets the drawer and carves the corner out of
   whatever scrolls beneath it. --v-layout-top/left are Vuetify's own layout
   offsets (bar height, drawer or rail width), so it follows rail collapse. */
.app-shell__main--inset::before {
  --app-shell-card-radius: 16px;
  content: "";
  position: fixed;
  top: var(--v-layout-top);
  left: var(--v-layout-left);
  width: var(--app-shell-card-radius);
  height: var(--app-shell-card-radius);
  z-index: 1003;
  pointer-events: none;
  background: radial-gradient(
    circle at 100% 100%,
    transparent calc(var(--app-shell-card-radius) - 0.5px),
    var(--app-shell-chrome, rgb(var(--v-theme-surface-container-low))) var(--app-shell-card-radius)
  );
  /* Same timing as Vuetify's own .v-main padding transition, so the corner
     tracks the drawer edge during rail collapse/expand. */
  transition: left 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

/* Sheet mode: the content is a sheet with its own right edge, so it also
   gets a rounded top-right corner, masked the same way. */
.app-shell__main--sheet::after {
  --app-shell-card-radius: 16px;
  content: "";
  position: fixed;
  top: var(--v-layout-top);
  right: var(--app-shell-sheet-gap, 0px);
  width: var(--app-shell-card-radius);
  height: var(--app-shell-card-radius);
  z-index: 1003;
  pointer-events: none;
  background: radial-gradient(
    circle at 0% 100%,
    transparent calc(var(--app-shell-card-radius) - 0.5px),
    var(--app-shell-chrome, rgb(var(--v-theme-surface-container-low))) var(--app-shell-card-radius)
  );
}

/* CORE-629: phone. The sheet scrolls under the fixed bar, so its top corners
   would scroll away and read square. Two fixed, chrome-coloured masks keep both
   corners round at any scroll position (desktop does the same for its corners). */
.app-shell__main--mobile-corners::before,
.app-shell__main--mobile-corners::after {
  --app-shell-card-radius: 16px;
  content: "";
  position: fixed;
  top: var(--v-layout-top);
  width: var(--app-shell-card-radius);
  height: var(--app-shell-card-radius);
  z-index: 1003;
  pointer-events: none;
}
.app-shell__main--mobile-corners::before {
  left: var(--app-shell-mobile-sheet-margin, 0px);
  background: radial-gradient(
    circle at 100% 100%,
    transparent calc(var(--app-shell-card-radius) - 0.5px),
    var(--app-shell-chrome, rgb(var(--v-theme-surface-container-low))) var(--app-shell-card-radius)
  );
}
.app-shell__main--mobile-corners::after {
  right: var(--app-shell-mobile-sheet-margin, 0px);
  background: radial-gradient(
    circle at 0% 100%,
    transparent calc(var(--app-shell-card-radius) - 0.5px),
    var(--app-shell-chrome, rgb(var(--v-theme-surface-container-low))) var(--app-shell-card-radius)
  );
}

/* CORE-629 / CORE-663: progressive blur behind the floating bottom nav, taller than the nav itself so
   the content around it blurs too. Three masked layers (2, 6, 16 px) ramp the blur in from nothing,
   the desk-coloured tint fades in with it; no hard band, taps pass through. */
.app-shell__bottom-fade {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: calc(
    var(--mobile-bottom-nav-height, 64px) + 2 * var(--mobile-bottom-nav-float, 10px) + 84px + env(safe-area-inset-bottom)
  );
  z-index: 9997;
  pointer-events: none;
  background: linear-gradient(
    to bottom,
    transparent 15%,
    color-mix(in srgb, var(--app-shell-chrome, rgb(var(--v-theme-surface-container-low))) 60%, transparent)
  );
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
  -webkit-mask-image: linear-gradient(to bottom, transparent 50%, #000 85%);
  mask-image: linear-gradient(to bottom, transparent 50%, #000 85%);
}
.app-shell__bottom-fade::before,
.app-shell__bottom-fade::after {
  content: "";
  position: absolute;
  inset: 0;
}
.app-shell__bottom-fade::before {
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 30%, #000 55%, transparent 75%);
  mask-image: linear-gradient(to bottom, transparent, #000 30%, #000 55%, transparent 75%);
}
.app-shell__bottom-fade::after {
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  -webkit-mask-image: linear-gradient(to bottom, transparent 30%, #000 55%, #000 75%, transparent 92%);
  mask-image: linear-gradient(to bottom, transparent 30%, #000 55%, #000 75%, transparent 92%);
}

/* No divider/border above this footer — removed per explicit feedback ("ta linia
   nad userem ma znikac"). Round 2 had gone the opposite way (adding an explicit
   border-top because the default VDivider read as invisible) on a misreading of
   the original ask; this corrects that. */
.app-shell__nav-footer {
  display: flex;
  justify-content: center;
  padding: 12px;
}

/* --appbar-row: the one shared height every app-bar leading element (the
   back arrow, the title's icon+text, the logo) is built to. Previously each
   element had its own hand-tuned padding/margin to fake a shared baseline
   under `align-items: flex-end` — fragile, and it broke again on every
   unrelated tweak. Now every element's own box is this height, so plain
   `align-items: center` puts all of their centers on one line by
   construction, not by pixel-guessing. Matches Vuetify's own
   `.v-toolbar-title` defaults (font-size 1.25rem / line-height 1.75rem),
   so the title no longer needs to fight the framework either. */
.app-shell__bar {
  --appbar-row: 28px;
}

.app-shell__bar :deep(.v-toolbar__content),
.app-shell__bar :deep(.v-toolbar__prepend),
.app-shell__bar :deep(.v-toolbar__append) {
  align-items: center;
}

/* Vuetify's own 20px inline-start margin on the title assumes a bare text
   label right after the edge. Here the app sets it (--app-shell-title-inset),
   so a title that leads the bar can line up with the page content below. */
.app-shell__bar :deep(.v-toolbar__content > .v-toolbar-title) {
  margin-inline-start: var(--app-shell-title-inset, 8px);
}

/* The bar's two outer edges are set by the app, so its leading/trailing
   content can line up with the app's own content below (apps/pwa: logo with
   the side-menu icons, avatar with the page-header icons — see AppLayout's
   shell edge tokens). Vuetify's own prepend/append margins are zeroed so
   these insets are the only offset from the viewport edge. */
.app-shell__bar :deep(.v-toolbar__prepend) {
  margin-inline-start: 0;
}

.app-shell__bar :deep(.v-toolbar__append) {
  margin-inline-end: 0;
}

.app-shell__bar-start {
  display: flex;
  align-items: center;
  min-height: var(--appbar-row);
  padding-inline-start: var(--app-shell-bar-start-inset, 8px);
}

.app-shell__bar-end {
  display: flex;
  align-items: center;
  padding-inline-end: var(--app-shell-bar-end-inset, 8px);
}

/* Back arrow + title read as one "← Patients" label on mobile. */
.app-shell__bar :deep(.v-toolbar__prepend:has(.app-shell__bar-start:not(:empty)) + .v-toolbar-title) {
  margin-inline-start: 0;
}

.app-shell__bar-start:empty {
  display: none;
}

/* The bottom nav (MobileNavPanel) is position: fixed, not a Vuetify layout item, so VMain
   never learns to reserve space for it — without this, scrollable content
   (e.g. entity list feeds) would end underneath the floating pill. Content
   still scrolls *under* the glass; this only lets the last row scroll clear
   of it (pill height + the gap above and below it). */
.app-shell__main--bottom-nav-space {
  padding-bottom: calc(
    var(--mobile-bottom-nav-height, 64px) + 2 * var(--mobile-bottom-nav-float, 10px) + env(safe-area-inset-bottom)
  );
}


</style>
