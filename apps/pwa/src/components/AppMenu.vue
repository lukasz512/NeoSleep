<template>
  <VMenu location="bottom end" content-class="app-menu" v-bind="$attrs">
    <template #activator="slotProps">
      <slot name="activator" v-bind="slotProps" />
    </template>
    <VList
      :density="density"
      :class="listClass"
      :aria-label="ariaLabel"
      class="app-menu__list"
    >
      <slot />
    </VList>
  </VMenu>
</template>

<script setup lang="ts">
/**
 * The one context-menu panel (CORE-380). Every action menu goes through this so the
 * panel looks the same everywhere: raised surface, border, shadow, and a fixed gap
 * between icon and label. The look lives in theme.scss under `.app-menu`; the
 * `menuAndAddConventions` guard fails the build on a raw <VMenu> outside this file.
 */
import { VMenu, VList } from "vuetify/components";

defineOptions({ inheritAttrs: false });

withDefaults(
  defineProps<{
    density?: "default" | "comfortable" | "compact";
    listClass?: string;
    ariaLabel?: string;
  }>(),
  { density: "comfortable", listClass: undefined, ariaLabel: undefined },
);
</script>
