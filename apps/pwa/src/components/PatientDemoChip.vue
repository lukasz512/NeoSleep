<template>
  <span class="patient-demo-chip" data-testid="patient-demo-chip">{{ t("patientDemo.chip") }}</span>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";

const { t } = useI18n();
</script>

<style scoped>
.patient-demo-chip {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--pk-soft, rgba(11, 107, 98, 0.12));
  color: var(--pk-pri, #0b6b62);
}
</style>
