<template>
  <div class="owner-panel" data-testid="owner-panel">
    <section class="owner-panel__section pwa-glass-panel" data-testid="owner-development">
      <header class="owner-panel__head">
        <h2 class="owner-panel__title">{{ t("app.ownerPanel.development.title") }}</h2>
        <dl v-if="development" class="owner-panel__counts" data-testid="owner-development-counts">
          <div><dt>{{ t("app.ownerPanel.development.building") }}</dt><dd data-testid="count-building">{{ development.building }}</dd></div>
          <div><dt>{{ t("app.ownerPanel.development.needsReview") }}</dt><dd data-testid="count-needs-review">{{ development.needsReview }}</dd></div>
          <div><dt>{{ t("app.ownerPanel.development.doneThisWeek") }}</dt><dd data-testid="count-done-week">{{ development.doneThisWeek }}</dd></div>
        </dl>
      </header>
      <AppInlineAlert v-if="developmentError" type="error" :text="t('app.ownerPanel.development.loadError')" />
      <template v-else-if="development">
        <h3 class="owner-panel__subtitle">{{ t("app.ownerPanel.development.waiting") }}</h3>
        <p v-if="development.rows.length === 0" class="owner-panel__empty" data-testid="owner-development-empty">{{ t("app.ownerPanel.development.empty") }}</p>
        <VTable v-else density="compact" class="owner-panel__table">
          <tbody>
            <tr v-for="row in visibleRows" :key="row.key" data-testid="owner-development-row">
              <td><span class="owner-panel__chip" :class="`owner-panel__chip--${row.kind}`">{{ t(`app.ownerPanel.development.kind.${row.kind}`) }}</span></td>
              <td class="owner-panel__key">{{ row.key }}</td>
              <td class="owner-panel__row-title">{{ row.title }}</td>
              <td class="owner-panel__age" :class="{ 'owner-panel__age--stale': row.stale }" :data-stale="row.stale ? 'true' : 'false'">
                {{ t(row.stale ? "app.ownerPanel.development.ageStale" : "app.ownerPanel.development.age", { n: row.ageDays }) }}
              </td>
              <td class="owner-panel__action">
                <VBtn variant="text" color="primary" size="small" :to="{ path: '/platform/board', query: { item: row.key } }">
                  {{ t(`app.ownerPanel.development.action.${row.kind}`) }}
                </VBtn>
              </td>
            </tr>
          </tbody>
        </VTable>
        <VBtn v-if="development.rows.length > COLLAPSED_ROWS" variant="text" size="small" class="owner-panel__more" data-testid="owner-development-more" @click="expanded = !expanded">
          {{ expanded ? t("app.ownerPanel.development.showFewer") : t("app.ownerPanel.development.showAll", { n: development.rows.length }) }}
        </VBtn>
      </template>
    </section>

    <section class="owner-panel__section pwa-glass-panel" data-testid="owner-doctors">
      <header class="owner-panel__head">
        <h2 class="owner-panel__title">{{ t("app.ownerPanel.doctors.title") }}</h2>
      </header>
      <AppInlineAlert v-if="doctorsError" type="error" :text="t('app.ownerPanel.doctors.loadError')" />
      <dl v-else-if="doctors" class="owner-panel__counts" data-testid="owner-doctors-counts">
        <div><dt>{{ t("app.ownerPanel.doctors.total") }}</dt><dd data-testid="doctors-total">{{ doctors.total }}</dd></div>
        <div><dt>{{ t("app.ownerPanel.doctors.new") }}</dt><dd data-testid="doctors-new">{{ doctors.new }}</dd></div>
        <div><dt>{{ t("app.ownerPanel.doctors.active") }}</dt><dd data-testid="doctors-active">{{ doctors.active }}</dd></div>
        <div><dt>{{ t("app.ownerPanel.doctors.inactive") }}</dt><dd data-testid="doctors-inactive">{{ doctors.inactive }}</dd></div>
      </dl>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { AppInlineAlert } from "@ui";
import { loadOwnerDevelopment, type OwnerDevelopment } from "../../composables/ownerPanel";
import { apiFetch } from "../../composables/useApi";

/** Owner Panel (CORE-670): Development first (what waits for the owner), Doctors last. Platform staff only; the view gates it. */
interface DoctorsSummary { total: number; new: number; active: number; inactive: number }

const { t } = useI18n();
const development = ref<OwnerDevelopment | null>(null);
const developmentError = ref(false);
const doctors = ref<DoctorsSummary | null>(null);
const doctorsError = ref(false);
/** The queue can be long; the Panel shows the oldest few and folds the rest. */
const COLLAPSED_ROWS = 8;
const expanded = ref(false);
const visibleRows = computed(() => (expanded.value ? development.value?.rows : development.value?.rows.slice(0, COLLAPSED_ROWS)) ?? []);

async function loadDoctors(): Promise<void> {
  try {
    const res = await apiFetch("/api/v1/doctors/summary", { handleErrors: false });
    if (!res.ok) throw new Error(String(res.status));
    doctors.value = (await res.json()) as DoctorsSummary;
  } catch {
    doctorsError.value = true;
  }
}

onMounted(() => {
  loadOwnerDevelopment().then(
    (d) => { development.value = d; },
    () => { developmentError.value = true; }
  );
  void loadDoctors();
});
</script>

<style scoped>
.owner-panel { display: grid; gap: 16px; }
.owner-panel__section {
  display: grid;
  gap: 8px;
  padding: 16px;
}
.owner-panel__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.owner-panel__title { margin: 0; font-size: 1.125rem; font-weight: 600; }
.owner-panel__subtitle { margin: 0; font-size: 0.8125rem; font-weight: 600; color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity)); }
.owner-panel__counts { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0; }
.owner-panel__counts div { display: grid; gap: 0; }
.owner-panel__counts dt { font-size: 0.75rem; color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity)); }
.owner-panel__counts dd { margin: 0; font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.owner-panel__empty { margin: 0; font-size: 0.875rem; color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity)); }
.owner-panel__chip { display: inline-block; padding: 0 8px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; background: rgba(var(--v-theme-primary), 0.12); color: rgb(var(--v-theme-primary)); }
.owner-panel__chip--decision { background: rgba(var(--v-theme-warning), 0.16); color: rgb(var(--v-theme-on-surface)); }
.owner-panel__key { font-variant-numeric: tabular-nums; white-space: nowrap; }
.owner-panel__row-title { width: 100%; }
.owner-panel__age { white-space: nowrap; font-variant-numeric: tabular-nums; }
.owner-panel__age--stale { color: rgb(var(--v-theme-error-ink)); font-weight: 600; }
.owner-panel__more { justify-self: start; }
.owner-panel__action { text-align: right; white-space: nowrap; }

/* Phone: each queue row becomes a small card (chip + key + age, then the title, then the action) instead of a 5-column table that overflows. */
@media (max-width: 599px) {
  .owner-panel__section { padding: 12px; }
  .owner-panel__counts { gap: 8px 20px; }
  .owner-panel__table :deep(table),
  .owner-panel__table :deep(tbody) { display: block; width: 100%; }
  .owner-panel__table :deep(tr) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 4px 8px;
    padding: 8px 0;
    border-bottom: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  }
  .owner-panel__table :deep(td) { display: block; height: auto; min-width: 0; padding: 0; border: 0; }
  .owner-panel__row-title { overflow-wrap: anywhere; }
  .owner-panel__action { white-space: normal; }
  .owner-panel__head { min-width: 0; }
  .owner-panel__section { min-width: 0; }
  .owner-panel__row-title { grid-column: 1 / -1; grid-row: 2; width: auto; }
  .owner-panel__age { justify-self: end; }
  .owner-panel__action { grid-column: 1 / -1; grid-row: 3; text-align: left; }
  .owner-panel__action :deep(.v-btn) { min-height: 44px; padding-inline: 0; }
}
</style>
