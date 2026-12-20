<template>
  <!-- NEO-233: a doctor's Panel is their own start screen; the router only lets them in while its switch is on. -->
  <DoctorPanel v-if="isDoctor" />
  <div v-else class="dashboard-view">
    <div class="dashboard-view__header">
      <p class="dashboard-view__placeholder">{{ t("user.dashboard.title") }}</p>
    </div>
    <OwnerPanel v-if="showOwnerPanel" />
    <DeviceOrderReconciliationCard mode="full" />
    <LabOrdersSwitchCard v-if="isAdmin" />
    <LabOrderSyncCard v-if="isAdmin" />
    <DeviceOrderCommentsCard v-if="isAdmin" />
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import DeviceOrderReconciliationCard from "../components/DeviceOrderReconciliationCard.vue";
import DeviceOrderCommentsCard from "../components/dashboard/DeviceOrderCommentsCard.vue";
import LabOrderSyncCard from "../components/dashboard/LabOrderSyncCard.vue";
import LabOrdersSwitchCard from "../components/dashboard/LabOrdersSwitchCard.vue";
import OwnerPanel from "../components/dashboard/OwnerPanel.vue";
import DoctorPanel from "../components/doctorPanel/DoctorPanel.vue";
import { isPlatformAdminUser, loadPlatformAdmin } from "../composables/usePlatformAdmin";
import { useAuthStore } from "../stores/auth";

const { t } = useI18n();
const authStore = useAuthStore();
/** The admin cards stay admin-only even though the route now also admits doctors. */
const isAdmin = computed(() => authStore.user?.role === "admin");
const isDoctor = computed(() => authStore.user?.role === "doctor");
/** CORE-670: the owner Panel (Development, Doctors) is for platform staff only; other admins keep the cards. */
const showOwnerPanel = computed(() => isAdmin.value && isPlatformAdminUser.value);
watch(
  () => authStore.user?.id,
  (id) => { if (id && isAdmin.value) void loadPlatformAdmin(id); },
  { immediate: true }
);
</script>

<style scoped>
.dashboard-view {
  display: grid;
  /* Rows as tall as their content: the view fills the page, and stretched rows made the card full-height (NEO-218 dev check). */
  align-content: start;
  gap: 16px;
  max-width: 100%;
  padding: 16px 0;
}

.dashboard-view__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dashboard-view__placeholder {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 0.9375rem;
}
</style>
