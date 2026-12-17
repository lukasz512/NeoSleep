<template>
  <AppFormDialog
    :model-value="modelValue"
    :title="presentation ? t('user.presentations.deck.editTitle') : t('user.presentations.deck.newTitle')"
    max-width="960"
    :dirty="dirty"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="deck-editor" data-testid="deck-editor">
      <VTextField
        v-if="!presentation"
        v-model="title"
        :label="t('user.presentations.form.fieldTitle')"
        density="comfortable"
        variant="outlined"
        hide-details="auto"
        data-testid="deck-title"
      />

      <div class="deck-editor__tools">
        <AppButton variant="text" size="small" data-testid="deck-import" @click="pickFiles">
          <AppIcon name="upload" class="deck-editor__icon" />
          {{ t("user.presentations.deck.import") }}
        </AppButton>
        <AppButton variant="text" size="small" :disabled="!parsed" data-testid="deck-export-pdf" @click="exportPdf">
          <AppIcon name="printer" class="deck-editor__icon" />
          {{ t("user.presentations.deck.exportPdf") }}
        </AppButton>
        <input ref="fileInput" type="file" multiple hidden data-testid="deck-import-input" @change="onFiles" />
      </div>
      <p class="deck-editor__hint">{{ t("user.presentations.deck.importHint") }}</p>

      <VTextarea
        v-model="source"
        :label="t('user.presentations.deck.source')"
        :loading="loading"
        rows="12"
        auto-grow
        max-rows="24"
        density="comfortable"
        variant="outlined"
        hide-details="auto"
        spellcheck="false"
        class="deck-editor__source"
        data-testid="deck-source"
      />

      <div class="deck-editor__preview" data-testid="deck-preview">
        <template v-if="parsed">
          <div class="deck-editor__stage">
            <PresentationHtmlStage :key="`${slideIndex}-${previewKey}`" :css="parsed.css" :slide-html="parsed.slides[slideIndex]?.html ?? ''" :slide-number="slideIndex + 1" :step="0" frozen />
          </div>
          <div class="deck-editor__pager">
            <AppButton icon variant="text" size="small" :disabled="slideIndex === 0" :aria-label="t('user.presentations.present.moveUp')" @click="slideIndex -= 1">
              <VIcon icon="mdi-chevron-left" />
            </AppButton>
            <span data-testid="deck-preview-position">{{ t("user.presentations.present.speaker.slideOf", { n: slideIndex + 1, total: parsed.slides.length }) }}</span>
            <AppButton icon variant="text" size="small" :disabled="slideIndex >= parsed.slides.length - 1" :aria-label="t('user.presentations.present.moveDown')" @click="slideIndex += 1">
              <VIcon icon="mdi-chevron-right" />
            </AppButton>
          </div>
        </template>
        <p v-else class="deck-editor__empty" data-testid="deck-preview-empty">{{ t("user.presentations.deck.noSlides") }}</p>
      </div>
    </div>

    <template #actions>
      <VSpacer />
      <AppButton variant="text" @click="$emit('update:modelValue', false)">{{ t("app.common.cancel") }}</AppButton>
      <AppButton variant="flat" :loading="saving" :disabled="!canSave" data-testid="deck-save" @click="save">
        {{ t("user.presentations.deck.save") }}
      </AppButton>
    </template>
  </AppFormDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { reportCaught } from "@api";
import AppButton from "./AppButton.vue";
import AppFormDialog from "./AppFormDialog.vue";
import AppIcon from "./AppIcon.vue";
import PresentationHtmlStage from "./PresentationHtmlStage.vue";
import { apiFetch } from "../composables/useApi";
import { showErrorToast } from "../composables/useErrorToast";
import { useNotifications } from "../composables/useNotifications";
import { assembleDeck, buildPrintHtml, tryParseDeck, type ImportFile } from "../utils/deckImport";

export interface DeckEditorPresentation {
  id: string;
  title: string;
  url: string;
}

const props = defineProps<{ modelValue: boolean; presentation: DeckEditorPresentation | null }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean]; saved: [] }>();

const { t } = useI18n();

const title = ref("");
const source = ref("");
const original = ref("");
const loading = ref(false);
const saving = ref(false);
const slideIndex = ref(0);
const previewKey = ref(0);
const fileInput = ref<HTMLInputElement | null>(null);

const parsed = computed(() => tryParseDeck(source.value));
const loaded = ref(false);
const dirty = computed(() => source.value !== original.value || (!props.presentation && title.value.trim().length > 0));
const canSave = computed(() => (props.presentation === null || loaded.value) && parsed.value !== null && (props.presentation !== null || title.value.trim().length > 0));

watch(
  () => parsed.value?.slides.length ?? 0,
  (count) => {
    if (slideIndex.value >= count) slideIndex.value = Math.max(0, count - 1);
  }
);

// Re-mount the preview after a pause in typing: a mount replays the slide's animations, which is the point of previewing.
let previewTimer: ReturnType<typeof setTimeout> | null = null;
watch(source, () => {
  if (previewTimer) clearTimeout(previewTimer);
  previewTimer = setTimeout(() => (previewKey.value += 1), 400);
});

async function load() {
  title.value = "";
  source.value = "";
  original.value = "";
  slideIndex.value = 0;
  loaded.value = false;
  if (!props.presentation) return;
  loading.value = true;
  try {
    const res = await apiFetch(props.presentation.url);
    if (res.ok) {
      source.value = await res.text();
      original.value = source.value;
      loaded.value = true;
    } else {
      throw new Error(`deck load failed: ${res.status}`);
    }
  } catch (err) {
    reportCaught(err, { where: "PresentationDeckEditor.load" });
    showErrorToast(err, { icon: "nav-presentations" });
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void load();
  },
  { immediate: true }
);

function pickFiles() {
  fileInput.value?.click();
}

function readFile(file: File): Promise<ImportFile> {
  const name = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      resolve(file.type.startsWith("image/") ? { name, dataUrl: result } : { name, text: result });
    };
    if (file.type.startsWith("image/")) reader.readAsDataURL(file);
    else reader.readAsText(file);
  });
}

async function onFiles(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  if (files.length === 0) return;
  try {
    source.value = assembleDeck(await Promise.all(files.map(readFile)));
    slideIndex.value = 0;
    if (!props.presentation && !title.value.trim()) title.value = files.find((f) => /\.html?$/i.test(f.name))?.name.replace(/\.html?$/i, "") ?? "";
  } catch (err) {
    if (err instanceof Error && err.message === "no-slides") {
      useNotifications().show(t("user.presentations.deck.importNoSlides"), "error", undefined, { icon: "nav-presentations" });
      return;
    }
    reportCaught(err, { where: "PresentationDeckEditor.import" });
    showErrorToast(err, { icon: "nav-presentations" });
  }
}

function exportPdf() {
  const deck = parsed.value;
  if (!deck) return;
  document.querySelectorAll("iframe[data-deck-print]").forEach((f) => f.remove());
  const frame = document.createElement("iframe");
  frame.setAttribute("data-deck-print", "");
  frame.setAttribute("sandbox", "allow-modals allow-same-origin");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.srcdoc = buildPrintHtml(deck, props.presentation?.title || title.value || "deck");
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}

async function save() {
  if (!canSave.value || saving.value) return;
  saving.value = true;
  try {
    const res = props.presentation
      ? await apiFetch(`/api/v1/presentation/${props.presentation.id}/deck`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ html: source.value }),
        })
      : await apiFetch("/api/v1/presentation-deck", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: title.value.trim(), html: source.value }),
        });
    if (res.ok) {
      original.value = source.value;
      emit("saved");
      emit("update:modelValue", false);
    }
  } catch (err) {
    reportCaught(err, { where: "PresentationDeckEditor.save" });
    showErrorToast(err, { icon: "nav-presentations" });
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.deck-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.deck-editor__tools {
  display: flex;
  gap: 8px;
}

.deck-editor__icon {
  width: 16px;
  height: 16px;
  margin-right: 4px;
}

.deck-editor__hint {
  margin: 0;
  font-size: 0.8125rem;
  opacity: 0.7;
}

.deck-editor__source :deep(textarea) {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8125rem;
  line-height: 1.4;
}

.deck-editor__stage {
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid rgb(var(--v-theme-on-surface) / 0.12);
}

.deck-editor__pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 8px;
  font-variant-numeric: tabular-nums;
}

.deck-editor__empty {
  margin: 0;
  padding: 24px 0;
  text-align: center;
  opacity: 0.7;
}
</style>
