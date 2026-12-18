<template>
  <AppConfirmDialog
    :model-value="modelValue"
    :text="text"
    :secondary-label="t('app.common.cancel')"
    :secondary-color="null"
    :primary-label="label"
    primary-color="error"
    primary-variant="text"
    :loading="loading"
    max-width="360"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @secondary="emit('update:modelValue', false)"
    @primary="emit('confirm')"
  />
</template>

<script setup lang="ts">
/** The one delete confirmation for an entity card; drive it with useEntityDelete. */
import { useI18n } from "vue-i18n";
import AppConfirmDialog from "./AppConfirmDialog.vue";

defineProps<{ modelValue: boolean; text: string; label: string; loading?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean]; confirm: [] }>();
const { t } = useI18n();
</script>
