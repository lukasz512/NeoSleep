<template>
  <VApp class="patient-layout">
    <VMain id="main-content" class="patient-layout__main" role="main">
      <RouterView />
    </VMain>
    <PatientTabBar v-if="route.meta.patientTabs" />
  </VApp>
</template>

<script setup lang="ts">
import { useRoute } from "vue-router";
import PatientTabBar from "../components/PatientTabBar.vue";

const route = useRoute();
</script>

<style scoped>
.patient-layout__main {
  min-height: 100dvh;
  padding-bottom: calc(96px + env(safe-area-inset-bottom));
}
</style>
