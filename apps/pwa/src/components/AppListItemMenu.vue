<template>
  <AppMenu>
    <template #activator="{ props: menuProps }">
      <AppButton
        v-bind="menuProps"
        icon
        variant="flat"
        size="small"
        class="app-list-item-menu__trigger"
        :aria-label="ariaLabel"
        @click.stop.prevent
      >
        <AppIcon name="dots-vertical" class="app-list-item-menu__icon" />
      </AppButton>
    </template>
    <slot />
  </AppMenu>
</template>

<script setup lang="ts">
import AppButton from "./AppButton.vue";
import AppIcon from "./AppIcon.vue";
import AppMenu from "./AppMenu.vue";

defineProps<{
  ariaLabel: string;
}>();
</script>

<style scoped>
.app-list-item-menu__trigger {
  min-width: var(--pwa-btn-min-width, 44px);
  min-height: var(--pwa-btn-min-height, 44px);
  border: none;
  box-shadow: none;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  flex-shrink: 0;

  &:hover {
    background: rgba(var(--v-theme-on-surface), 0.08);
  }
}

.app-list-item-menu__icon {
  width: 22px;
  height: 22px;
  display: block;
}
</style>
