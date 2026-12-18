<template>
  <AppFormDialog
    :model-value="modelValue"
    :title="t('user.resources.documents.history.title')"
    closable
    :max-width="480"
    data-testid="library-history-dialog"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @close="emit('update:modelValue', false)"
  >
    <p
      v-if="failed"
      class="library-history__empty"
      data-testid="library-history-failed"
    >
      {{ t("user.resources.documents.history.failed") }}
    </p>
    <p
      v-else-if="loaded && versions.length === 0"
      class="library-history__empty"
    >
      {{ t("user.resources.documents.history.empty") }}
    </p>
    <ul v-else class="library-history__list">
      <li
        v-for="v in versions"
        :key="v.versionId"
        class="library-history__row"
        data-testid="library-history-row"
        :data-current="v.isCurrent"
      >
        <span class="library-history__main">
          <span class="library-history__name">{{
            t("user.resources.documents.history.version", { n: v.versionNo })
          }}</span>
          <span class="library-history__detail">{{ detail(v) }}</span>
        </span>
        <span
          v-if="v.isCurrent"
          class="library-history__current"
          data-testid="library-history-current"
          >{{ t("user.resources.documents.history.current") }}</span
        >
        <AppButton
          v-else
          variant="text"
          size="small"
          data-testid="library-history-restore"
          :loading="busy === v.versionId"
          @click="restoreVersion(v)"
        >
          {{ t("user.resources.documents.history.restore") }}
        </AppButton>
      </li>
    </ul>
  </AppFormDialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../AppButton.vue";
import AppFormDialog from "../AppFormDialog.vue";
import { useLibrary, type LibraryVersion } from "../../composables/useLibrary";
import { useNotifications } from "../../composables/useNotifications";

/**
 * Version history of one library file (NEO-261): newest first, the current
 * version flagged, any older one restorable. Admin and manager only; the API
 * refuses everyone else.
 */
const props = defineProps<{ modelValue: boolean; slug: string }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();

const { t, locale } = useI18n();
const { history, restore } = useLibrary();
const { show } = useNotifications();

const versions = ref<LibraryVersion[]>([]);
const loaded = ref(false);
const failed = ref(false);
const busy = ref<string | null>(null);

const DATE_LOCALES: Record<string, string> = {
  en: "en",
  pl: "pl",
  mx: "es-MX",
};

function detail(v: LibraryVersion): string {
  const date = v.uploadedAt
    ? new Date(v.uploadedAt).toLocaleDateString(
        DATE_LOCALES[locale.value] ?? locale.value,
        { day: "numeric", month: "short", year: "numeric" },
      )
    : "";
  return t("user.resources.documents.history.detail", {
    slides: v.slides,
    date,
    who: v.uploadedBy ?? "",
  });
}

async function refresh(): Promise<void> {
  loaded.value = false;
  failed.value = false;
  try {
    versions.value = await history(props.slug);
  } catch (err) {
    failed.value = true;
    reportCaught(err, { where: "LibraryHistoryDialog.refresh" });
  } finally {
    loaded.value = true;
  }
}

async function restoreVersion(v: LibraryVersion): Promise<void> {
  busy.value = v.versionId;
  try {
    await restore(props.slug, v.versionId);
    await refresh();
  } catch (err) {
    reportCaught(err, { where: "LibraryHistoryDialog.restore" });
    show(t("user.resources.documents.history.restoreFailed"), "error");
  } finally {
    busy.value = null;
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void refresh();
  },
  { immediate: true },
);
</script>

<style scoped>
.library-history__list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.library-history__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid rgb(var(--v-theme-on-surface), 0.08);
}
.library-history__row:last-child {
  border-bottom: 0;
}
.library-history__main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.library-history__name {
  font-weight: 600;
}
.library-history__detail,
.library-history__empty {
  font-size: 0.875rem;
  opacity: 0.7;
}
.library-history__current {
  font-size: 0.75rem;
  font-weight: 600;
  padding: 4px 8px;
  border-radius: 8px;
  background: rgb(var(--v-theme-primary), 0.12);
  color: rgb(var(--v-theme-primary));
}
</style>
