<template>
  <div class="inbox-view" data-testid="inbox-view">
    <header class="inbox-view__head">
      <p class="inbox-view__sub">{{ t("user.inbox.subtitle") }}</p>
    </header>

    <div
      class="inbox-view__drop"
      :class="{ 'inbox-view__drop--over': over }"
      data-testid="inbox-drop"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="onDrop"
    >
      <input ref="fileEl" type="file" multiple class="inbox-view__file" data-testid="inbox-file" tabindex="-1" :accept="INBOX_ACCEPT" @change="onPicked" />
      <span>{{ over ? t("user.inbox.dropActive") : t("user.inbox.dropHint") }}</span>
      <AppButton color="primary" :loading="inbox.uploading.value > 0" data-testid="inbox-add" @click="fileEl?.click()">{{ t("user.inbox.add") }}</AppButton>
    </div>
    <p v-if="inbox.rejected.value" class="inbox-view__error" role="alert" data-testid="inbox-rejected">{{ t(`search.inbox.rejected.${inbox.rejected.value}`) }}</p>
    <p v-else-if="inbox.failed.value" class="inbox-view__error" role="alert" data-testid="inbox-failed">{{ t("search.inbox.error") }}</p>

    <p v-if="!sorted.length" class="inbox-view__empty" data-testid="inbox-empty">{{ t("user.inbox.empty") }}</p>
    <ul v-else class="inbox-view__list" :aria-label="t('user.inbox.listLabel')">
      <li v-for="w in sorted" :key="w.id" class="inbox-view__item" :class="{ 'inbox-view__item--open': openId === w.id }" data-testid="inbox-item">
        <button type="button" class="inbox-view__row" :aria-expanded="openId === w.id" :aria-label="t('search.inbox.waiting.open', { name: w.filename })" @click="toggle(w.id)">
          <AppIcon name="file" class="inbox-view__icon" aria-hidden="true" />
          <span class="inbox-view__name">{{ w.filename }}</span>
          <span class="inbox-view__due" :class="{ 'inbox-view__due--urgent': daysUntil(w.expiresAt) <= 1 }" data-testid="inbox-due">
            {{ t("user.inbox.deletedOn", { date: dateLabel(w.expiresAt) }) }}
          </span>
        </button>

        <section v-if="openId === w.id" class="inbox-view__assign" data-testid="inbox-assign">
          <template v-if="!chosen">
            <h2 class="inbox-view__h2">{{ t("user.inbox.suggestions") }}</h2>
            <p v-if="loadingProposals" class="inbox-view__hint">{{ t("user.inbox.loading") }}</p>
            <p v-else-if="!proposals?.candidates.length" class="inbox-view__hint" data-testid="inbox-nomatch">{{ t("search.inbox.noMatch") }}</p>
            <ul v-else class="inbox-view__hits">
              <li v-for="c in proposals.candidates" :key="c.id">
                <button type="button" class="inbox-view__hit" data-testid="inbox-suggestion" @click="choose({ id: c.id, label: c.label, birthDate: null })">
                  <span>{{ c.label }}</span>
                  <span class="inbox-view__hint">{{ t("user.inbox.fromName") }}</span>
                </button>
              </li>
            </ul>

            <h2 class="inbox-view__h2">{{ t("user.inbox.search") }}</h2>
            <div class="inbox-view__search">
              <VTextField
                v-model="query"
                class="inbox-view__field"
                :label="t('user.inbox.searchLabel')"
                data-testid="inbox-search"
                density="comfortable"
                variant="outlined"
                hide-details
                autocomplete="off"
                @update:model-value="scheduleSearch"
              />
              <VTextField
                v-model="birthDate"
                class="inbox-view__field"
                type="date"
                :label="t('user.inbox.birthDate')"
                data-testid="inbox-birthdate"
                density="comfortable"
                variant="outlined"
                hide-details
                @update:model-value="scheduleSearch"
              />
            </div>
            <p v-if="searched && !hits.length" class="inbox-view__hint" data-testid="inbox-search-empty">{{ t("user.inbox.searchEmpty") }}</p>
            <ul v-if="hits.length" class="inbox-view__hits">
              <li v-for="h in hits" :key="h.id">
                <button type="button" class="inbox-view__hit" data-testid="inbox-hit" @click="choose(h)">
                  <span>{{ h.label }}</span>
                  <span class="inbox-view__hint">{{ h.birthDate ? t("user.inbox.born", { date: dateLabel(h.birthDate) }) : t("user.inbox.noBirthDate") }}</span>
                </button>
              </li>
            </ul>

            <div class="inbox-view__actions">
              <AppButton variant="outlined" color="primary" data-testid="inbox-create" @click="createPatient(w.id)">{{ createLabel }}</AppButton>
              <AppButton variant="text" color="error" data-testid="inbox-delete" @click="confirmDeleteId = w.id">{{ t("search.inbox.dismiss") }}</AppButton>
            </div>
          </template>

          <template v-else>
            <h2 class="inbox-view__h2">{{ t("user.inbox.confirmTitle") }}</h2>
            <p class="inbox-view__confirm" data-testid="inbox-confirm">
              {{ t("user.inbox.confirmText", { file: w.filename, name: chosen.label }) }}
              <strong v-if="chosen.birthDate">{{ t("user.inbox.born", { date: dateLabel(chosen.birthDate) }) }}</strong>
            </p>
            <div class="inbox-view__actions">
              <AppButton color="primary" :loading="inbox.busy.value" data-testid="inbox-attach" @click="attach(w.id)">{{ t("user.inbox.attach") }}</AppButton>
              <AppButton variant="text" @click="chosen = null">{{ t("user.inbox.back") }}</AppButton>
            </div>
          </template>
        </section>
      </li>
    </ul>

    <AppConfirmDialog
      :model-value="confirmDeleteId !== null"
      :title="t('user.inbox.deleteTitle')"
      :text="t('user.inbox.deleteText')"
      :secondary-label="t('user.inbox.cancel')"
      :primary-label="t('search.inbox.dismiss')"
      primary-color="error"
      @update:model-value="(v: boolean) => { if (!v) confirmDeleteId = null; }"
      @secondary="confirmDeleteId = null"
      @primary="onDelete"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * CORE-512: the document inbox view. Files dropped anywhere in the app wait here for a person to
 * assign them to a patient. Every file shows the day it is deleted; nothing is attached without
 * choosing a patient and confirming name and birth date. Search is by name (birth date optional),
 * never by an ID number. Story: docs/stories/core-512-document-inbox-view.md.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import AppButton from "../components/AppButton.vue";
import AppIcon from "../components/AppIcon.vue";
import AppConfirmDialog from "../components/AppConfirmDialog.vue";
import { useNotifications } from "../composables/useNotifications";
import {
  useDocumentInbox,
  daysUntil,
  INBOX_ACCEPT,
  type InboxPatientHit,
  type InboxProposals,
} from "../composables/useDocumentInbox";
import { filesFromTransfer } from "../composables/useWorkAttachments";

const { t } = useI18n();
const router = useRouter();
const notifications = useNotifications();
const inbox = useDocumentInbox();

const fileEl = ref<HTMLInputElement | null>(null);
const over = ref(false);
const openId = ref<string | null>(null);
const proposals = ref<InboxProposals | null>(null);
const loadingProposals = ref(false);
const chosen = ref<InboxPatientHit | null>(null);
const query = ref("");
const birthDate = ref("");
const hits = ref<InboxPatientHit[]>([]);
const searched = ref(false);
const confirmDeleteId = ref<string | null>(null);

/** Soonest deletion first: the file that is about to disappear is the first thing on the screen. */
const sorted = computed(() => [...inbox.waiting.value].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)));

const createLabel = computed(() =>
  proposals.value?.suggestedName ? t("search.inbox.createPatient", { name: proposals.value.suggestedName }) : t("search.inbox.createPatientBlank"),
);

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

async function toggle(id: string): Promise<void> {
  if (openId.value === id) {
    openId.value = null;
    return;
  }
  openId.value = id;
  chosen.value = null;
  proposals.value = null;
  query.value = "";
  birthDate.value = "";
  hits.value = [];
  searched.value = false;
  loadingProposals.value = true;
  proposals.value = await inbox.getProposals(id);
  loadingProposals.value = false;
}

let timer: ReturnType<typeof setTimeout> | undefined;
function scheduleSearch(): void {
  clearTimeout(timer);
  timer = setTimeout(() => void runSearch(), 250);
}
async function runSearch(): Promise<void> {
  const q = query.value.trim();
  if (q.length < 2) {
    hits.value = [];
    searched.value = false;
    return;
  }
  hits.value = await inbox.searchPatients(q, birthDate.value || undefined);
  searched.value = true;
}
onBeforeUnmount(() => clearTimeout(timer));

function choose(hit: InboxPatientHit): void {
  chosen.value = hit;
}

async function attach(id: string): Promise<void> {
  const patient = chosen.value;
  if (!patient) return;
  const ok = await inbox.attach(id, patient.id);
  if (ok) {
    notifications.show(t("search.inbox.attached"), "success", "search.inbox.attached");
    openId.value = null;
    chosen.value = null;
  } else {
    notifications.show(t("search.inbox.attachFailed"), "error", "search.inbox.attachFailed");
  }
}

/** Create patient reuses the patient form: it opens with the name from the file and attaches the file after saving. */
function createPatient(id: string): void {
  const name = proposals.value?.suggestedName ?? "";
  void router.push({ name: "patients", query: { new: "1", inbox: id, ...(name ? { name } : {}) } });
}

async function onDelete(): Promise<void> {
  const id = confirmDeleteId.value;
  confirmDeleteId.value = null;
  if (!id) return;
  const ok = await inbox.dismiss(id);
  if (ok && openId.value === id) openId.value = null;
}

async function onPicked(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  await inbox.stageFiles(files);
}

async function onDrop(e: DragEvent): Promise<void> {
  over.value = false;
  await inbox.stageFiles(filesFromTransfer(e.dataTransfer));
}

onMounted(() => void inbox.loadWaiting());
</script>

<style scoped>
.inbox-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  max-width: 880px;
  margin: 0 auto;
  padding: 16px;
}
.inbox-view__title {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}
.inbox-view__sub,
.inbox-view__hint,
.inbox-view__empty {
  margin: 0;
  font-size: 14px;
  color: rgba(var(--v-theme-on-surface), 0.65);
}
.inbox-view__h2 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.inbox-view__drop {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px;
  border: 1px dashed rgba(var(--v-theme-on-surface), 0.3);
  border-radius: 12px;
}
.inbox-view__drop--over {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.06);
}
.inbox-view__file {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}
.inbox-view__error {
  margin: 0;
  color: rgb(var(--v-theme-error-ink));
}
.inbox-view__list,
.inbox-view__hits {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.inbox-view__item {
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: 12px;
}
.inbox-view__row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 16px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.inbox-view__icon {
  flex: none;
  width: 20px;
  height: 20px;
  opacity: 0.6;
}
.inbox-view__row {
  flex-wrap: wrap;
}
.inbox-view__name {
  flex: 1 1 160px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.inbox-view__due {
  flex: none;
  font-size: 13px;
  color: rgba(var(--v-theme-on-surface), 0.65);
}
.inbox-view__due--urgent {
  color: rgb(var(--v-theme-error-ink));
  font-weight: 600;
}
.inbox-view__assign {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0 16px 16px;
}
.inbox-view__search {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 12px;
}
@media (max-width: 600px) {
  .inbox-view__search {
    grid-template-columns: 1fr;
  }
}
.inbox-view__row:focus-visible,
.inbox-view__hit:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}
.inbox-view__hit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.inbox-view__hit:hover {
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.inbox-view__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.inbox-view__confirm {
  margin: 0;
}
</style>
