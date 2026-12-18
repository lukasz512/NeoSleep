<template>
  <div class="patient-home" data-testid="patient-home">
    <h1>{{ t("patientHome.title") }}</h1>
    <p>{{ t("patientHome.soon") }}</p>
    <AppButton variant="text" class="text-none" data-testid="patient-signout" @click="signOut">
      {{ t("patientHome.signOut") }}
    </AppButton>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import AppButton from "../components/AppButton.vue";
import { usePatientSession } from "../patient/session";

/** Placeholder home; the shell and Inicio arrive with the next slice. */
const { t } = useI18n();
const router = useRouter();
const session = usePatientSession();

async function signOut(): Promise<void> {
  await session.signOut();
  await router.replace("/p/login");
}
</script>

<style scoped>
.patient-home {
  padding: var(--space-6, 24px) var(--space-4, 16px);
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
}
</style>
