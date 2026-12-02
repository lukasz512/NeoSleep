<template>
  <div
    class="video-card"
    :class="{ 'video-card--pressing': pressing, 'video-card--row': layout === 'row', 'video-card--done': isOpened, 'video-card--drop': dragging }"
    :data-status="isOpened ? 'completed' : 'not_started'"
    role="button"
    tabindex="0"
    :aria-label="t('user.resources.documents.open', { title })"
    data-testid="resource-document-tile"
    :data-document-id="item.id"
    @click="open"
    @keydown.enter.prevent="open"
    @keydown.space.prevent="open"
    @animationend="pressing = false"
    @dragover="onDragOver"
    @dragleave="dragging = false"
    @drop="onDrop"
  >
    <div class="video-card__thumb" :data-state="coverState">
      <img
        v-if="coverState !== 'error'"
        class="video-card__image"
        :src="featuredCoverHref(item)"
        alt=""
        loading="lazy"
        decoding="async"
        @load="coverState = 'ready'"
        @error="coverState = 'error'"
      />
      <span class="video-card__status" :class="isOpened ? 'video-card__status--completed' : 'video-card__status--not_started'" data-testid="document-status">
        {{ t(isOpened ? "user.resources.documents.status.opened" : "user.resources.documents.status.not_opened") }}
      </span>
      <span v-if="isNew" class="video-card__new" data-testid="document-new">{{ t("user.resources.documents.new") }}</span>
      <span v-if="dragging" class="video-card__replace-hint" data-testid="document-drop-hint">{{ t("user.resources.documents.replace.drop") }}</span>
      <span v-if="replacing" class="video-card__replace-hint" data-testid="document-replacing">{{ t("user.resources.documents.replace.working") }}</span>
      <span class="video-card__duration" data-testid="document-slides">{{ t("user.resources.documents.slides", { n: item.slides }) }}</span>
    </div>
    <span class="video-card__body">
      <span class="video-card__title-row">
        <span class="video-card__title">{{ title }}</span>
        <VMenu location="bottom end">
          <template #activator="{ props: menuProps }">
            <button
              v-bind="menuProps"
              type="button"
              class="video-card__menu"
              data-testid="document-menu"
              :title="t('user.resources.documents.menu.label')"
              :aria-label="t('user.resources.documents.menu.label')"
              @click.stop
              @keydown.enter.stop
              @keydown.space.stop
            >
              <AppIcon name="dots-vertical" />
            </button>
          </template>
          <VList density="compact" class="video-card__menu-list">
            <VListItem
              v-if="isOpened"
              data-testid="document-mark-not-opened"
              :title="t('user.resources.documents.menu.markNotOpened')"
              @click="markNotOpened(item.id)"
            />
            <VListItem v-else data-testid="document-mark-opened" :title="t('user.resources.documents.menu.markOpened')" @click="markOpened(item.id)" />
            <template v-if="canManage">
              <VListItem data-testid="document-replace" :title="t('user.resources.documents.menu.replace')" @click="fileInput?.click()" />
              <VListItem data-testid="document-history" :title="t('user.resources.documents.menu.history')" @click="historyOpen = true" />
            </template>
          </VList>
        </VMenu>
      </span>
      <span v-if="openedLine" class="video-card__status-line video-card__status-line--completed" data-testid="document-status-line">{{ openedLine }}</span>
      <span class="video-card__meta">
        <span class="video-card__author">{{ metaLine }}</span>
        <span class="video-card__langs">
          <span class="video-card__lang">
            <PartnerLanguageFlag :code="item.language" />
            {{ item.language.toUpperCase() }}
          </span>
        </span>
      </span>
      <span v-if="canManage" class="video-card__manage" data-testid="document-manage" @click.stop @keydown.stop>
        <AppButton variant="tonal" size="small" data-testid="document-replace-button" :loading="replacing" @click="fileInput?.click()">
          {{ t("user.resources.documents.menu.replace") }}
        </AppButton>
        <AppButton variant="text" size="small" data-testid="document-history-button" @click="historyOpen = true">
          {{ t("user.resources.documents.menu.history") }}
        </AppButton>
      </span>
    </span>
    <input v-if="canManage" ref="fileInput" type="file" accept="application/pdf" hidden data-testid="document-replace-input" @click.stop @change="onPick" />
    <LibraryHistoryDialog v-if="canManage" v-model="historyOpen" :slug="item.id" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "../AppButton.vue";
import AppIcon from "../AppIcon.vue";
import LibraryHistoryDialog from "./LibraryHistoryDialog.vue";
import { useAuthStore } from "../../stores/auth";
import { useLibrary } from "../../composables/useLibrary";
import { useNotifications } from "../../composables/useNotifications";
import { readPdfPreview } from "../../utils/pdfCover";
import PartnerLanguageFlag from "./PartnerLanguageFlag.vue";
import { featuredResourceHref, featuredCoverHref, isNewEdition, type FeaturedResource } from "../../config/featuredResources";
import { useFeaturedProgress } from "../../composables/useFeaturedProgress";
import "./resourceCards.css";

/**
 * One of the app's own PDFs as a card with the anatomy of a webinar card
 * (ResourceVideoTile): 16:9 cover, state badge top-left, slide count
 * bottom-right, "New" top-right for 30 days after an edition, two-line title,
 * a meta line and the language. A click opens the file in a new tab and
 * records it as opened (opened = completed); the menu marks by hand.
 */
const props = withDefaults(defineProps<{ item: FeaturedResource; layout?: "card" | "row"; now?: Date }>(), {
  layout: "card",
  now: () => new Date(),
});
const { t, locale } = useI18n();

const coverState = ref<"loading" | "ready" | "error">("loading");
const { opened, markOpened, markNotOpened } = useFeaturedProgress();

const title = computed(() => t(props.item.titleKey));
const isOpened = computed(() => props.item.id in opened);
const isNew = computed(() => isNewEdition(props.item.editionDate, props.now));

/** The app's internal locale ids are not all valid BCP 47 tags (mx = es-MX). */
const DATE_LOCALES: Record<string, string> = { en: "en", pl: "pl", mx: "es-MX" };
function formatDate(date: string, withYear: boolean): string {
  return new Date(date).toLocaleDateString(DATE_LOCALES[locale.value] ?? locale.value, {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

const openedLine = computed(() => {
  const at = opened[props.item.id]?.completedAt;
  return at ? t("user.resources.documents.openedOn", { date: formatDate(at, false) }) : "";
});
const metaLine = computed(() => {
  if (props.item.editionDate) return t("user.resources.documents.edition", { date: formatDate(props.item.editionDate, true) });
  return props.item.subtitleKey ? t(props.item.subtitleKey) : "";
});

const auth = useAuthStore();
const { replace, restore } = useLibrary();
const { show } = useNotifications();
const canManage = computed(() => auth.user?.role === "admin" || auth.user?.role === "manager");
const fileInput = ref<HTMLInputElement | null>(null);
const historyOpen = ref(false);
const dragging = ref(false);
const replacing = ref(false);

function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

async function replaceWith(file: File): Promise<void> {
  if (replacing.value) return;
  if (!isPdf(file)) {
    show(t("user.resources.documents.replace.notPdf"), "error");
    return;
  }
  replacing.value = true;
  try {
    const preview = await readPdfPreview(file);
    const previous = await replace(props.item.id, { pdf: file, cover: preview.cover, slides: preview.slides });
    coverState.value = "loading";
    show(t("user.resources.documents.replace.done"), "success", undefined, {
      action: previous
        ? {
            labelKey: "notification.action.undo",
            run: () => {
              void restore(props.item.id, previous).catch((err: unknown) => {
                reportCaught(err, { where: "ResourceDocumentTile.undo" });
                show(t("user.resources.documents.history.restoreFailed"), "error");
              });
            },
          }
        : undefined,
    });
  } catch (err) {
    reportCaught(err, { where: "ResourceDocumentTile.replace" });
    show(t("user.resources.documents.replace.failed"), "error");
  } finally {
    replacing.value = false;
  }
}

function onPick(event: Event): void {
  const input = event.target as HTMLInputElement; // the change event comes from the file input rendered above
  const file = input.files?.[0];
  input.value = "";
  if (file) void replaceWith(file);
}

function onDragOver(event: DragEvent): void {
  if (!canManage.value || !event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  dragging.value = true;
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  if (!canManage.value) return;
  const file = event.dataTransfer?.files[0];
  if (!file) return;
  event.preventDefault();
  void replaceWith(file);
}

const pressing = ref(false);
function open(): void {
  pressing.value = false;
  requestAnimationFrame(() => (pressing.value = true));
  if (!props.item.file) return;
  window.open(featuredResourceHref(props.item), "_blank", "noopener");
  void markOpened(props.item.id);
}
</script>
