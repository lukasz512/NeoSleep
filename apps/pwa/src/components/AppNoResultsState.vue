<template>
  <AppStateView class="app-entity-list__no-results-placeholder app-no-results-state" :title="title" :subtitle="subtitle" mascot="no-results">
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

defineProps<{
  title: string;
  subtitle?: string;
  clearLabel: string;
  clearing?: boolean;
}>();

defineEmits<{ clear: [] }>();
</script>

