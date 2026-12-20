<template>
  <VAlert type="warning" variant="tonal" density="compact" class="work-readonly" data-testid="work-board-read-only">
    <strong>{{ t("workBoard.readOnly.title") }}</strong>
    <p>{{ t("workBoard.readOnly.body") }}</p>
    <a :href="LIVE_BOARD_URL" rel="noopener">{{ t("workBoard.readOnly.link") }}</a>
  </VAlert>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { LIVE_BOARD_URL } from "../../composables/useWorkBoard";

/** CORE-586: this server's board takes no writes (CORE-350); say so before anything is typed. */
const { t } = useI18n();
</script>

<style scoped>
.work-readonly a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
  color: inherit;
}
</style>
