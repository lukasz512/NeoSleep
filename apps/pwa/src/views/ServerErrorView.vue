<template>
  <div data-testid="server-error-page">
    <ErrorPageShell
      step-key="server-error"
      mascot="error"
      :title="t('app.errorPage.serverError.title')"
      :subtitle="t('app.errorPage.serverError.subtitle')"
    >
      <template #top>
        <AppButton variant="text" prepend-icon="mdi-home-outline" class="text-none" data-testid="error-go-home" @click="goHome">
          {{ t("app.errorPage.goHome") }}
        </AppButton>
      </template>
      <template #bottom>
        <AppButton color="primary" size="large" block class="text-none" data-testid="error-retry" @click="retry">
          {{ t("app.errorPage.retry") }}
        </AppButton>
      </template>
    </ErrorPageShell>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import AppButton from "../components/AppButton.vue";
import ErrorPageShell from "../components/ErrorPageShell.vue";
import { useAuthStore } from "../stores/auth";
import { homePathForRole } from "../router/routes";

/** CORE-568: a screen failed to load (broken chunk, server down). Retry reloads the app. */
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const homePath = computed(() => (auth.isAuthenticated ? homePathForRole(auth.user?.role) : "/login"));

function goHome() {
  void router.push(homePath.value);
}

/** The screen that failed, when the router recorded it (an internal path only). */
const failedPath = computed(() => {
  const from = route.query.from;
  return typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : null;
});

function retry() {
  window.location.assign(router.resolve(failedPath.value ?? homePath.value).href);
}
</script>
