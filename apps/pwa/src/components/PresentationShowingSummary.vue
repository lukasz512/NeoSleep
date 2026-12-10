<template>
  <VDialog :model-value="modelValue" max-width="640" @update:model-value="$emit('update:modelValue', $event)">
    <VCard data-testid="showing-summary">
      <VCardTitle class="d-flex align-center justify-space-between">
        <span>{{ t("user.presentations.summary.title") }}</span>
        <AppButton icon variant="text" :aria-label="t('user.presentations.close')" @click="$emit('update:modelValue', false)">
          <VIcon icon="mdi-close" />
        </AppButton>
      </VCardTitle>
      <VCardText>
        <p v-if="!showing" class="text-medium-emphasis">{{ t("user.presentations.summary.empty") }}</p>
        <template v-else>
          <div class="showing-summary__kpis">
            <div>
              <div class="showing-summary__label">{{ t("user.presentations.summary.totalTime") }}</div>
              <div class="showing-summary__value" data-testid="summary-total-time">{{ formatTime(showing.total_duration_sec) }}</div>
            </div>
            <div>
              <div class="showing-summary__label">{{ t("user.presentations.summary.slidesShown") }}</div>
              <div class="showing-summary__value">{{ showing.slide_views.length }}</div>
            </div>
            <div>
              <div class="showing-summary__label">{{ t("user.presentations.summary.average") }}</div>
              <div class="showing-summary__value" data-testid="summary-average">
                {{ showing.average_rating === null ? "–" : `${showing.average_rating} / 10` }}
              </div>
            </div>
          </div>
          <table class="showing-summary__table">
            <thead>
              <tr>
                <th>{{ t("user.presentations.summary.slide") }}</th>
                <th>{{ t("user.presentations.summary.time") }}</th>
                <th>{{ t("user.presentations.summary.rating") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="v in showing.slide_views" :key="v.slide" :data-testid="`summary-row-${v.slide}`">
                <td>{{ v.slide }}</td>
                <td>{{ formatTime(v.duration_sec) }}</td>
                <td>
                  <span v-if="v.rating === null" class="text-medium-emphasis">{{ t("user.presentations.summary.notRated") }}</span>
                  <span v-else class="showing-summary__rating">
                    <span class="showing-summary__bar"><span :style="{ width: `${v.rating * 10}%` }" /></span>
                    {{ v.rating }}/10
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </template>
      </VCardText>
    </VCard>
  </VDialog>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import AppButton from "./AppButton.vue";
import type { SavedShowing } from "./PresentationPresenter.vue";

defineProps<{ modelValue: boolean; showing: SavedShowing | null }>();
defineEmits<{ "update:modelValue": [value: boolean] }>();

const { t } = useI18n();

function formatTime(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
</script>

<style scoped>
.showing-summary__kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 16px;
}

.showing-summary__label {
  font-size: 0.75rem;
  color: rgb(var(--v-theme-on-surface) / 0.6);
}

.showing-summary__value {
  font-size: 1.5rem;
  font-weight: 700;
}

.showing-summary__table {
  width: 100%;
  border-collapse: collapse;
}

.showing-summary__table th,
.showing-summary__table td {
  padding: 8px 4px;
  text-align: left;
  border-bottom: 1px solid rgb(var(--v-theme-on-surface) / 0.12);
}

.showing-summary__rating {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.showing-summary__bar {
  display: inline-block;
  width: 96px;
  height: 8px;
  border-radius: 4px;
  background: rgb(var(--v-theme-on-surface) / 0.1);
  overflow: hidden;
}

.showing-summary__bar > span {
  display: block;
  height: 100%;
  background: rgb(var(--v-theme-primary));
}
</style>
