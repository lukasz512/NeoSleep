<template>
  <div class="patient-login">
    <AuthCard class="patient-login__card" :title="t('patientLogin.title')" :loading="busy" :step-key="step">
      <form v-if="step === 'email'" class="patient-login__form" novalidate @submit.prevent="sendCode">
        <p>{{ t("patientLogin.emailIntro") }}</p>
        <VTextField
          v-model="email"
          type="email"
          inputmode="email"
          autocomplete="email"
          density="comfortable"
          :label="t('patientLogin.email')"
          data-testid="patient-login-email"
        />
        <AppButton color="primary" size="large" block class="text-none" type="submit" :loading="busy" :disabled="!emailValid" data-testid="patient-login-send">
          {{ t("patientLogin.sendCode") }}
        </AppButton>
      </form>
      <form v-else class="patient-login__form" novalidate @submit.prevent="submitCode">
        <p>{{ t("patientLogin.codeIntro", { email }) }}</p>
        <VTextField
          v-model="code"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          density="comfortable"
          :label="t('patientLogin.code')"
          :error-messages="wrong ? [t('patientLogin.wrongCode')] : []"
          data-testid="patient-login-code"
        />
        <AppButton color="primary" size="large" block class="text-none" type="submit" :loading="busy" :disabled="code.length !== 6" data-testid="patient-login-verify">
          {{ t("patientLogin.verify") }}
        </AppButton>
        <AppButton variant="text" block class="text-none" :disabled="busy" data-testid="patient-login-resend" @click="sendCode">
          {{ t("patientLogin.resend") }}
        </AppButton>
      </form>
    </AuthCard>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { AuthCard } from "@ui";
import AppButton from "../components/AppButton.vue";
import { usePatientSession } from "../patient/session";

/**
 * Patient sign-in (NEO-335): an email, then the 6-digit code sent to it. The reply to "send code" is the same whether
 * or not the email is known, so this screen always moves to the code step.
 */
const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const session = usePatientSession();

const step = ref<"email" | "code">("email");
const email = ref("");
const code = ref("");
const busy = ref(false);
const wrong = ref(false);

const emailValid = computed(() => /^\S+@\S+\.\S+$/.test(email.value.trim()));

async function sendCode(): Promise<void> {
  busy.value = true;
  try {
    await session.requestCode(email.value.trim(), locale.value);
    code.value = "";
    wrong.value = false;
    step.value = "code";
  } finally {
    busy.value = false;
  }
}

async function submitCode(): Promise<void> {
  busy.value = true;
  wrong.value = false;
  try {
    if (await session.verifyCode(email.value.trim(), code.value)) {
      const redirect = typeof route.query.redirect === "string" && route.query.redirect.startsWith("/p") ? route.query.redirect : "/p";
      await router.replace(redirect);
    } else {
      wrong.value = true;
    }
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.patient-login {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: var(--space-4, 16px);
}

.patient-login__card {
  width: 100%;
  max-width: 440px;
}

.patient-login__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4, 16px);
}

.patient-login__form p {
  margin: 0;
}
</style>
