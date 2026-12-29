<template>
  <div class="patient-pain" data-testid="patient-pain">
    <h1>{{ t("patientPain.title") }}</h1>

    <section class="patient-pain__advice pk-card pk-card--enter" data-testid="patient-pain-advice">
      {{ t("patientPain.advice") }}
    </section>

    <AppButton color="primary" size="large" block class="text-none" data-testid="patient-pain-tell" @click="tell">
      {{ t("patientPain.tell") }}
    </AppButton>
    <p v-if="told" role="status" class="patient-pain__told pk-card" data-testid="patient-pain-told">
      {{ t("patientPain.told") }}
      <PatientDemoChip />
    </p>

    <section class="patient-pain__note pk-card pk-card--enter">
      <label for="patient-note" class="patient-pain__label">{{ t("patientPain.noteTitle") }}</label>
      <VTextarea
        id="patient-note"
        v-model="note"
        rows="4"
        auto-grow
        density="comfortable"
        :placeholder="t('patientPain.notePlaceholder')"
        hide-details
        data-testid="patient-pain-note"
      />
      <p class="patient-pain__private">{{ t("patientPain.private") }}</p>
      <AppButton color="primary" size="large" block class="text-none" data-testid="patient-pain-save" @click="save">
        {{ t("patientPain.save") }}
      </AppButton>
      <p v-if="saved" role="status" data-testid="patient-pain-saved">{{ t("patientPain.saved") }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import AppButton from "../components/AppButton.vue";
import PatientDemoChip from "../components/PatientDemoChip.vue";

/**
 * Jaw-pain advice and a private daily note. The note lives only in this browser (localStorage), which is the
 * "only you see it" behaviour. Telling the clinic is a demo confirmation: no backend yet (CORE-771).
 */
const { t } = useI18n();
const NOTE_KEY = "patient-note";

function readNote(): string {
  try {
    return localStorage.getItem(NOTE_KEY) ?? "";
  } catch {
    return "";
  }
}

const note = ref(readNote());
const saved = ref(false);
const told = ref(false);

function save(): void {
  try {
    localStorage.setItem(NOTE_KEY, note.value);
    saved.value = true;
  } catch {
    saved.value = false;
  }
}

function tell(): void {
  told.value = true;
}
</script>

<style scoped>
.patient-pain {
  padding: 24px 16px 112px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 560px;
  margin: 0 auto;
}
.patient-pain h1 {
  font-size: 1.75rem;
  margin: 0 0 4px;
}
.patient-pain__advice {
  padding: 16px;
  font-size: 16px;
  line-height: 1.6;
}
.patient-pain__told {
  padding: 16px;
  margin: 0;
  font-size: 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.patient-pain__note {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.patient-pain__label {
  font-size: 20px;
  font-weight: 700;
}
.patient-pain__private,
.patient-pain__note p {
  margin: 0;
  font-size: 14px;
  color: var(--pk-sub, #222e2c);
}
</style>
