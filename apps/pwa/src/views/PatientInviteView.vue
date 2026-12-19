<template>
  <div class="patient-invite">
    <AuthCard class="patient-invite__card" :title="t('patientInvite.title')" :loading="phase === 'working'">
      <div v-if="phase === 'invalid'" class="patient-invite__body" role="alert" data-testid="patient-invite-invalid">
        <p>{{ t("patientInvite.invalid") }}</p>
        <AppButton color="primary" size="large" block class="text-none" @click="router.replace('/p/login')">
          {{ t("patientInvite.signIn") }}
        </AppButton>
      </div>
      <div v-else class="patient-invite__body">
        <p>{{ t("patientInvite.working") }}</p>
      </div>
    </AuthCard>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { AuthCard } from "@ui";
import AppButton from "../components/AppButton.vue";
import { usePatientSession } from "../patient/session";

/** The emailed invite link (/patient-app#<token>): redeems the one-time token, then opens the patient app. */
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const session = usePatientSession();
const phase = ref<"working" | "invalid">("working");

onMounted(async () => {
  const token = route.hash.replace(/^#/, "");
  if (token && (await session.redeemInvite(token))) {
    await router.replace("/p");
  } else {
    phase.value = "invalid";
  }
});
</script>

<style scoped>
.patient-invite {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: var(--space-4, 16px);
}

.patient-invite__card {
  width: 100%;
  max-width: 440px;
}

.patient-invite__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
  text-align: center;
}

.patient-invite__body p {
  margin: 0;
}
</style>
