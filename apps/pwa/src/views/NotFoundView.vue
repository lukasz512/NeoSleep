<template>
  <div data-testid="not-found-page">
    <ErrorPageShell
      step-key="not-found"
      mascot="not-found"
      :title="t('app.errorPage.notFound.title')"
      :subtitle="t('app.errorPage.notFound.subtitle')"
    >
      <template #top>
        <AppButton variant="text" prepend-icon="mdi-arrow-left" class="text-none" data-testid="error-go-back" @click="goBack">
          {{ t("app.errorPage.goBack") }}
        </AppButton>
      </template>
      <BridgeRunnerGame />
      <template #bottom>
        <AppButton color="primary" size="large" block class="text-none" data-testid="error-go-home" @click="goHome">
          {{ t("app.errorPage.goHome") }}
        </AppButton>
      </template>
    </ErrorPageShell>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import AppButton from "../components/AppButton.vue";
import ErrorPageShell from "../components/ErrorPageShell.vue";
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
