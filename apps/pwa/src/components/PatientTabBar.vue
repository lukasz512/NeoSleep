<template>
  <nav class="patient-tabs" :aria-label="t('patientNav.label')" data-testid="patient-tabs">
    <RouterLink v-for="tab in PATIENT_TABS" :key="tab.key" :to="tab.to" class="patient-tabs__tab" :data-testid="`patient-tab-${tab.key}`" :exact="tab.to === '/p'">
      <span class="patient-tabs__icon-wrap">
        <AppIcon :name="tab.icon" class="patient-tabs__icon" />
        <span v-if="tab.badge === 'notices' && unreadNotices > 0" class="patient-tabs__badge" :data-testid="`patient-tab-badge-${tab.key}`">{{ unreadNotices }}</span>
      </span>
      <span class="patient-tabs__label">{{ t(tab.labelKey) }}</span>
    </RouterLink>
  </nav>
</template>

<script setup lang="ts">
import { onMounted } from "vue";
import { useI18n } from "vue-i18n";
import AppIcon from "./AppIcon.vue";
import { PATIENT_TABS } from "../patient/nav";
import { refreshUnreadNotices, unreadNotices } from "../patient/notices";

const { t } = useI18n();
onMounted(refreshUnreadNotices);
</script>

<style scoped>
.patient-tabs {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 10;
  display: flex;
  gap: 4px;
  padding: 6px;
  border-radius: 28px;
  background: var(--pk-glass, rgba(var(--v-theme-surface), 0.82));
  backdrop-filter: blur(26px) saturate(190%);
  -webkit-backdrop-filter: blur(26px) saturate(190%);
  box-shadow: inset 0 1px 0 var(--pk-edge, transparent), inset 0 0 0 1px var(--pk-line, rgba(var(--v-theme-on-surface), 0.08)), 0 18px 40px -22px var(--pk-shade, rgba(0, 0, 0, 0.2));
}

.patient-tabs__tab {
  flex: 1;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border-radius: 22px;
  color: var(--pk-sub, rgba(var(--v-theme-on-surface), 0.72));
  text-decoration: none;
  font-size: 0.8125rem;
  font-weight: 500;
  transition: background-color 0.25s ease, color 0.25s ease, scale 0.5s var(--pk-spring, ease);
}

.patient-tabs__tab.router-link-exact-active,
.patient-tabs__tab[aria-current="page"] {
  background: var(--pk-soft, rgba(var(--v-theme-primary), 0.14));
  color: var(--pk-pri, rgb(var(--v-theme-primary)));
}

.patient-tabs__tab:active {
  scale: 0.94;
}

@media (prefers-reduced-motion: reduce) {
  .patient-tabs__tab {
    transition: none;
  }
}

.patient-tabs__icon-wrap {
  position: relative;
  display: inline-flex;
}

.patient-tabs__badge {
  position: absolute;
  top: -4px;
  right: -10px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 18px;
  text-align: center;
}

.patient-tabs__icon {
  width: 24px;
  height: 24px;
}

@media (prefers-reduced-motion: reduce) {
  .patient-tabs__tab {
    transition: none;
  }
}
</style>
