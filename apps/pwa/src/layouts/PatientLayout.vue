<template>
  <VApp class="patient-layout pk" :class="{ 'pk--night': part === 'night' }">
    <PatientSky :part="part" />
    <PatientAppBar v-if="route.meta.patientTabs" :night="part === 'night'" />
    <VMain id="main-content" class="patient-layout__main" role="main">
      <RouterView />
    </VMain>
    <PatientTabBar v-if="route.meta.patientTabs" />
  </VApp>
</template>

<script setup lang="ts">
import { useRoute } from "vue-router";
import { PatientSky, dayPartAt } from "@neo/ui";
import { computed } from "vue";
import PatientAppBar from "../components/PatientAppBar.vue";
import PatientTabBar from "../components/PatientTabBar.vue";

const route = useRoute();
const part = computed(() => dayPartAt(new Date()));
</script>

<style scoped>
.patient-layout__main {
  min-height: 100dvh;
  position: relative;
  z-index: 1;
  color: var(--pk-ink);
  padding-bottom: calc(96px + env(safe-area-inset-bottom));
}
</style>
