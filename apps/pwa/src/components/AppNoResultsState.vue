<template>
  <AppStateView class="app-entity-list__no-results-placeholder app-no-results-state" :title="title" :subtitle="subtitle">
    <template #icon>
      <div class="app-entity-list__no-results-icon-wrap" aria-hidden="true">
        <AppIcon name="search" class="app-entity-list__no-results-icon" />
      </div>
    </template>
    <template #cta>
      <AppButton variant="outlined" color="primary" :loading="clearing" class="app-entity-list__no-results-clear" @click="$emit('clear')">
        {{ clearLabel }}
      </AppButton>
    </template>
  </AppStateView>
</template>

<script setup lang="ts">
// CORE-566: "the search or filter matched nothing" — one component for every list.
import { AppStateView } from "@ui";
import AppButton from "./AppButton.vue";
import AppIcon from "./AppIcon.vue";

defineProps<{
  title: string;
  subtitle?: string;
  clearLabel: string;
  clearing?: boolean;
}>();

defineEmits<{ clear: [] }>();
</script>

<style scoped>
.app-no-results-state :deep(.app-state-view__icon) {
  color: rgb(var(--v-theme-primary));
}

.app-entity-list__no-results-icon-wrap,
.app-entity-list__no-results-icon {
  width: 100%;
  height: 100%;
}
</style>
