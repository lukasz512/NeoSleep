<template>
  <div class="error-page" data-testid="not-found-page">
    <AppStateView :title="t('app.errorPage.notFound.title')" :subtitle="t('app.errorPage.notFound.subtitle')" mascot="not-found">
      <template #cta>
        <BridgeRunnerGame />
        <div class="error-page__actions">
          <AppButton color="primary" data-testid="error-go-home" @click="goHome">{{ t("app.errorPage.goHome") }}</AppButton>
          <AppButton variant="text" data-testid="error-go-back" @click="goBack">{{ t("app.errorPage.goBack") }}</AppButton>
        </div>
      </template>
    </AppStateView>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { AppStateView } from "@ui";
import AppButton from "../components/AppButton.vue";
import BridgeRunnerGame from "../components/BridgeRunnerGame.vue";
import { useAuthStore } from "../stores/auth";
import { homePathForRole } from "../router/routes";

/** CORE-568: unknown link. The URL stays; the way out is home (login when signed out) or back. */
const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const homePath = computed(() => (auth.isAuthenticated ? homePathForRole(auth.user?.role) : "/login"));

function goHome() {
  void router.push(homePath.value);
}

function goBack() {
  if (window.history.length > 1) router.back();
  else void router.push(homePath.value);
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
  margin-top: 16px;
}
</style>
