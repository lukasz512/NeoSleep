<template>
  <div class="error-page" data-testid="server-error-page">
    <AppStateView :title="t('app.errorPage.serverError.title')" :subtitle="t('app.errorPage.serverError.subtitle')" mascot="error">
      <template #cta>
        <div class="error-page__actions">
          <AppButton color="primary" data-testid="error-retry" @click="retry">{{ t("app.errorPage.retry") }}</AppButton>
          <AppButton variant="text" data-testid="error-go-home" @click="goHome">{{ t("app.errorPage.goHome") }}</AppButton>
        </div>
      </template>
    </AppStateView>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { AppStateView } from "@ui";
import AppButton from "../components/AppButton.vue";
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

<style scoped>
.error-page {
  min-height: 70dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
}
.error-page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}
</style>
