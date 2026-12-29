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
      <span class="patient-pain__label">{{ t("patientPain.noteTitle") }}</span>
      <p v-if="note" class="patient-pain__preview" data-testid="patient-pain-preview">{{ note }}</p>
      <AppButton color="primary" size="large" block class="text-none" data-testid="patient-pain-open" @click="open = true">
        {{ t(note ? "patientPain.noteEdit" : "patientPain.noteOpen") }}
      </AppButton>
    </section>

    <Transition name="pain-sheet">
      <div v-if="open" class="patient-pain__overlay" data-testid="patient-pain-sheet">
        <div class="patient-pain__backdrop" data-testid="patient-pain-backdrop" @click="open = false" />
        <section class="patient-pain__sheet pk-card" role="dialog" aria-modal="true" :aria-label="t('patientPain.noteTitle')">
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
          <button type="button" class="patient-pain__close" data-testid="patient-pain-close" @click="open = false">
            {{ t("patientPain.close") }}
          </button>
        </section>
      </div>
    </Transition>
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
const open = ref(false);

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
.patient-pain__preview { white-space: pre-wrap; }
.patient-pain__overlay { position: fixed; inset: 0; z-index: 30; display: flex; align-items: flex-end; justify-content: center; }
.patient-pain__backdrop { position: absolute; inset: 0; background: rgba(8, 42, 39, 0.4); }
.patient-pain__sheet {
  position: relative;
  width: 100%;
  max-width: 560px;
  padding: 16px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-radius: 24px 24px 0 0;
}
.patient-pain__close {
  min-height: 44px;
  border: 0;
  border-radius: 12px;
  background: var(--pk-soft, rgba(11, 107, 98, 0.13));
  color: var(--pk-ink, #0b2a27);
  font: inherit;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}
.pain-sheet-enter-active, .pain-sheet-leave-active { transition: opacity 0.25s ease; }
.pain-sheet-enter-active .patient-pain__sheet, .pain-sheet-leave-active .patient-pain__sheet { transition: transform 0.35s cubic-bezier(0.34, 1.2, 0.5, 1); }
.pain-sheet-enter-from, .pain-sheet-leave-to { opacity: 0; }
.pain-sheet-enter-from .patient-pain__sheet, .pain-sheet-leave-to .patient-pain__sheet { transform: translateY(100%); }
@media (prefers-reduced-motion: reduce) {
  .pain-sheet-enter-active, .pain-sheet-leave-active, .pain-sheet-enter-active .patient-pain__sheet, .pain-sheet-leave-active .patient-pain__sheet { transition: none; }
}
.patient-pain__private,
.patient-pain__note p {
  margin: 0;
  font-size: 14px;
  color: var(--pk-sub, #222e2c);
}
</style>
