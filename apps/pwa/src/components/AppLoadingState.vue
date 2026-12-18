<template>
  <!-- CORE-566: one skeleton for anything that loads in a page — never a full-page spinner. -->
  <AppSkeletonLines class="app-loading-state" :lines="5" :instant="instant" :aria-label="label ?? t('layout.loader.label')" />
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import AppSkeletonLines from "./AppSkeletonLines.vue";

defineProps<{
  label?: string;
  /** The caller already waited out the 200 ms. */
  instant?: boolean;
}>();

const { t } = useI18n();
</script>

<style scoped>
.app-loading-state {
  width: 100%;
  max-width: 640px;
  margin-inline: auto;
  padding: 32px 24px;
}
</style>
