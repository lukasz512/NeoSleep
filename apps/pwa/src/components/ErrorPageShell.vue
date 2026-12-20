<template>
  <div class="error-shell" :class="{ 'error-shell--public': framed }">
    <BrandWordmarkFold
      v-if="showLogo"
      class="error-shell__logo"
      :dark="isDark"
      :height="32"
      data-testid="error-logo"
    />
    <component :is="framed ? AuthCard : 'div'" class="error-shell__card" v-bind="framed ? { stepKey } : {}">
      <div class="error-shell__body">
        <div v-if="$slots.top" class="error-shell__top">
          <slot name="top" />
        </div>
        <AppStateView :title="title" :subtitle="subtitle" :mascot="mascot" class="error-shell__state">
          <template v-if="$slots.default" #cta>
            <slot />
          </template>
        </AppStateView>
        <div class="error-shell__bottom">
          <slot name="bottom" />
        </div>
      </div>
    </component>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AuthCard, AppStateView, BrandWordmarkFold } from "@ui";
import type { MascotScene } from "@ui";
import { useThemeStore } from "@stores";
import { useAuthStore } from "../stores/auth";

/**
 * CORE-568: one glass card for the 404 and 500 pages. Logo above the card (only when signed out: the signed-in
 * app shell already shows it), a quiet action at the top, the one primary action at the bottom.
 */
defineProps<{ title: string; subtitle: string; mascot: MascotScene; stepKey: string }>();

const auth = useAuthStore();
const themeStore = useThemeStore();
// Signed in, the page already sits in the app's own card: no second frame, no second logo.
const framed = computed(() => !auth.isAuthenticated);
const showLogo = framed;
const isDark = computed(() => themeStore.mode === "dark");
</script>

<style scoped>
.error-shell {
  min-height: 70dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  padding: 24px 16px;
}
.error-shell--public {
  /* Signed out the page owns the whole viewport: centre logo + card top to bottom. */
  min-height: 100dvh;
}
.error-shell__logo {
  flex-shrink: 0;
}
.error-shell__card {
  width: 100%;
  max-width: 480px;
}
.error-shell__body {
  padding: 12px 20px 20px;
}
.error-shell__top {
  display: flex;
  justify-content: flex-start;
  margin-bottom: 4px;
}
.error-shell__state {
  padding: 8px 8px 16px;
}
.error-shell__bottom {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
</style>
