<template>
  <component :is="tag" class="pk-card" :class="{ 'pk-card--enter': enter }" :style="{ '--o': order }" data-testid="glass-card">
    <slot />
  </component>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ tag?: string; enter?: boolean; order?: number }>(), { tag: "section", enter: true, order: 0 });
</script>
