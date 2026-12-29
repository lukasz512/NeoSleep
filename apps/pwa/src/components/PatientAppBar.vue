<template>
  <header class="patient-appbar" data-testid="patient-appbar">
    <RouterLink to="/p" class="patient-appbar__logo" :aria-label="t('patientTop.home')">
      <BrandLogo variant="wordmark" :dark="night" class="patient-appbar__mark" />
    </RouterLink>
    <RouterLink to="/p/mas" class="patient-appbar__avatar" data-testid="patient-appbar-avatar" :aria-label="t('patientTop.account')">
      <span aria-hidden="true">{{ initial }}</span>
    </RouterLink>
  </header>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { BrandLogo } from "@neo/ui";
import { fetchMe } from "../patient/api";

defineProps<{ night?: boolean }>();
const { t } = useI18n();
const firstName = ref<string | null>(null);
const initial = computed(() => (firstName.value?.trim()[0] ?? "").toUpperCase() || "•");

onMounted(() => {
  fetchMe()
    .then((me) => {
      firstName.value = me.first_name;
    })
    .catch(() => {
      // benign: the avatar falls back to a dot without the name
    });
});
</script>

<style scoped>
.patient-appbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: calc(56px + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) 20px 0;
}
.patient-appbar__logo {
  display: flex;
  align-items: center;
}
.patient-appbar__mark {
  height: 24px;
  width: auto;
}
.patient-appbar__avatar {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--pk-glass);
  border: 1px solid var(--pk-edge);
  box-shadow: 0 4px 16px var(--pk-shade);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  color: var(--pk-pri);
  font-weight: 600;
  font-size: 16px;
  text-decoration: none;
  transition: scale 0.25s var(--pk-spring);
}
.patient-appbar__avatar:active {
  scale: 0.92;
}
</style>
