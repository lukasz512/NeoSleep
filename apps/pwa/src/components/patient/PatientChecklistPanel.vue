<template>
  <div class="studies">
    <!-- One item's title, status, actions, result and history — a plain row, or the open tab of the Historia clínica. -->
    <DefineItemBody v-slot="{ item }">

              <div class="studies__item-main" :class="{ 'studies__item-main--result': resultEntry(item) }">
                <div class="studies__item-text">
                  <span class="studies__item-title">
                    {{ itemTitle(item) }}
                    <span v-if="hasNew(item)" class="studies__new" data-testid="studies-new">{{ t("app.clinical.new") }}</span>
                  </span>
                  <span class="studies__item-status">{{ statusLine(item) }}</span>
                  <span v-if="seenBy(resultEntry(item) ?? item.history[0])" class="studies__seen-by" data-testid="studies-seen-by">
                    <AppIcon name="eye" class="studies__seen-icon" />{{ seenBy(resultEntry(item) ?? item.history[0]) }}
                  </span>
                  <!-- STOP-Bang is half the patient's, half the specialist's: show each half's own state. -->
                  <span v-if="item.actions.form === 'stop_bang' && item.status !== 'missing'" class="studies__split" :aria-label="t('app.clinical.split.aria')">
                    <span v-for="half in stopBangHalves(item)" :key="half.key" class="studies__split-half" :class="`studies__split-half--${half.state}`">
                      <AppIcon :name="half.state === 'done' ? 'check-circle' : 'clock'" class="studies__split-icon" />
                      <span>{{ half.label }}</span>
                      <small v-if="half.date">{{ half.date }}</small>
                    </span>
                  </span>
                  <span v-if="!resultEntry(item) && latestSummary(item)" class="studies__item-summary">{{ latestSummary(item) }}</span>
                </div>
                <!-- Done (or S-T-O-P in): the result replaces the buttons; the rest lives under ⋯. -->
                <div v-if="resultEntry(item)" class="studies__item-actions">
                  <AppButton
                    v-if="item.actions.form === 'stop_bang' && item.status === 'partial'"
                    color="warning"
                    variant="tonal"
                    size="small"
                    @click="openCompleteBang(item)"
                  >
                    {{ t("app.clinical.completeBang") }}
                  </AppButton>
                  <AppListItemMenu :aria-label="t('app.clinical.action.more', { item: itemTitle(item) })">
                    <VListItem :title="t('app.clinical.action.view')" @click="viewResult(item)">
                      <template #prepend><AppIcon name="eye" /></template>
                    </VListItem>
                    <VListItem v-if="item.actions.print" :title="t('app.clinical.action.print')" @click="onPrint(item.key)">
                      <template #prepend><AppIcon name="printer" /></template>
                    </VListItem>
                    <VListItem v-if="item.actions.fill" :title="t('app.clinical.action.newVersion')" @click="onFill(item)">
                      <template #prepend><AppIcon name="pencil" /></template>
                    </VListItem>
                    <VListItem v-if="item.actions.upload" :title="t('app.clinical.action.upload')" @click="openUpload(item.key)">
                      <template #prepend><AppIcon name="upload" /></template>
                    </VListItem>
                    <VListItem :title="t('app.clinical.action.history', { n: item.history.length })" @click="toggle(item.key)">
                      <template #prepend><AppIcon name="clock" /></template>
                    </VListItem>
                  </AppListItemMenu>
                </div>
                <div v-else class="studies__item-actions">
                  <AppButton v-if="item.actions.qr && item.status !== 'done'" variant="text" size="small" @click="resend([item.key])">
                    <template #prepend><AppIcon name="qr-code" /></template>
                    {{ t("app.clinical.action.qr") }}
                  </AppButton>
                  <AppButton v-if="item.actions.fill" variant="text" size="small" @click="onFill(item)">
                    <template #prepend><AppIcon name="pencil" /></template>
                    {{ t("app.clinical.action.fill") }}
                  </AppButton>
                  <AppButton v-if="item.actions.print" variant="text" size="small" :loading="printingKey === item.key" @click="onPrint(item.key)">
                    <template #prepend><AppIcon name="printer" /></template>
                    {{ t("app.clinical.action.print") }}
                  </AppButton>
                  <AppButton v-if="item.actions.upload" variant="text" size="small" @click="openUpload(item.key)">
                    <template #prepend><AppIcon name="upload" /></template>
                    {{ t("app.clinical.action.upload") }}
                  </AppButton>
                </div>
              </div>

              <ChecklistResult
                v-if="resultEntry(item)"
                class="studies__result"
                :entry="resultEntry(item)"
                @print="onPrint(item.key)"
                @open-file="(entry) => openEntry(item, entry)"
              />

              <template v-if="item.history.length">
                <button
                  v-if="!resultEntry(item)"
                  type="button"
                  class="studies__history-toggle"
                  :aria-expanded="expanded.has(item.key)"
                  :aria-controls="`studies-history-${item.key}`"
                  @click="toggle(item.key)"
                >
                  <AppIcon :name="expanded.has(item.key) ? 'chevron-up' : 'chevron-down'" />
                  {{ t("app.clinical.action.history", { n: item.history.length }) }}
                </button>
                <VExpandTransition>
                  <ul v-show="expanded.has(item.key)" :id="`studies-history-${item.key}`" class="studies__history">
                    <li v-for="entry in item.history" :key="entry.id">
                      <button type="button" class="studies__history-entry" @click="openEntry(item, entry)">
                        <span class="studies__history-date">{{ formatDate(entry.created_at) }}</span>
                        <span>{{ entryLine(entry) }}</span>
                        <span v-if="entry.is_new" class="studies__new">{{ t("app.clinical.new") }}</span>
                      </button>
                      <AppButton
                        v-if="isAdmin && entry.type === 'upload' && !entry.sleep_study_id"
                        icon
                        variant="text"
                        size="small"
                        :aria-label="t('app.common.remove')"
                        @click="checklistApi.deleteUpload(entry.id)"
                      >
                        <AppIcon name="trash" />
                      </AppButton>
                      <AppButton
                        v-if="entry.type === 'sleep_study' && entry.sleep_study"
                        icon
                        variant="text"
                        size="small"
                        :aria-label="t('app.common.remove')"
                        @click="askDeleteSleepStudy(entry.sleep_study.id)"
                      >
                        <AppIcon name="trash" />
                      </AppButton>
                    </li>
                  </ul>
                </VExpandTransition>
              </template>
    </DefineItemBody>

    <FormRenderer
      v-model="showSleepStudyAdd"
      :fields="sleepStudyFormFields"
      title-key="app.sleepStudies.form.title"
      draft-scope="session"
      submit-label-key="app.sleepStudies.form.submit"
      @submit="onSleepStudyAdd"
    />
    <FormRenderer
      v-model="showSleepStudyEdit"
      :fields="sleepStudyFormFields"
      :initial-data="editingSleepStudy ?? undefined"
      title-key="app.sleepStudies.form.title"
      draft-scope="session"
      edit-title-key="app.sleepStudies.form.editTitle"
      submit-label-key="app.sleepStudies.form.submit"
      edit-submit-label-key="app.sleepStudies.form.editSubmit"
      @submit="onSleepStudyEdit"
    />
    <ClinicalQuestionnaireDialog
      v-model="questionnaireDialog.open"
      :kind="questionnaireDialog.kind"
      :mode="questionnaireDialog.mode"
      :record="questionnaireDialog.record"
      :saving="saving"
      :pdf-loading="printingKey !== null"
      :date-of-birth="dateOfBirth"
      :gender="gender"
      :height-cm="heightCm ?? null"
      :legacy-tmj-finding="legacyTmjFinding"
      @save="onQuestionnaireSave"
      @pdf="onPrintRecord"
    />
    <QuestionnaireQrDialog
      v-if="!sharedQrDialog"
      v-model="qrDialog.open"
      :title="qrDialog.title"
      :url="qrDialog.url"
    />
    <SendEmailDialog
      v-model="emailDialog.open"
      :items="emailableItems"
      :open-keys="openEmailKeys"
      :recipient="emailDialog.recipient"
      :language="emailDialog.language"
      :sends="emailDialog.sends"
      :sending="emailing"
      :error="emailDialog.error"
      :item-title="itemTitle"
      :format-date-time="formatDateTime"
      @send="onEmailSend"
    />
    <HistoriaPrintDialog v-model="historiaPrintOpen" :can-sign="isDoctor" :consent-signed-on="consentSignedOn" @print="onHistoriaPrint" />
    <StudyUploadDialog
      v-model="uploadDialog.open"
      :items="items"
      :item-title="itemTitle"
      :initial-item="uploadDialog.item"
      :saving="saving"
      @submit="onUpload"
    />
    <AppConfirmDialog
      v-model="deleteSleepStudy.open"
      :text="t('app.sleepStudies.deleteConfirmText')"
      :secondary-label="t('app.common.cancel')"
      :secondary-color="null"
      :primary-label="t('app.common.remove')"
      primary-color="error"
      primary-variant="text"
      :loading="deleteSleepStudy.loading"
      :persistent="false"
      max-width="400"
      @secondary="deleteSleepStudy.open = false"
      @primary="onConfirmDeleteSleepStudy"
    />

    <AppLoadingState v-if="checklistApi.loading.value && !checklist" />
    <AppErrorState
      v-else-if="checklistApi.loadError.value"
      :error="checklistApi.loadFailure.value"
      :subtitle="t('app.clinical.errorLoad')"
      :refresh-label="t('app.errorState.refresh')"
      :loading="checklistApi.loading.value"
      @refresh="checklistApi.load"
    />
    <template v-else-if="checklist">
      <header class="studies__header">
        <AppSegmentProgress
          v-if="items.length > 1"
          class="studies__progress"
          :segments="checklistSegments(items)"
          :label="t('app.clinical.progress', summary)"
          :meta="waitingCount ? t('app.clinical.progressWaiting', { n: waitingCount }) : undefined"
        />
        <div class="studies__header-actions">
          <!-- The QR button is also the link's status (NEO-93) — no separate "waiting" banner. -->
          <QrStatusButton
            v-if="showsPatientActions && !hideQrButton"
            class="studies__qr"
            :request="checklist.pending_requests[0] ?? null"
            :expired="checklist.expired_request ?? null"
            :available="patientCanStillDoSomething"
            :creating="qrCreating"
            :failed="qrFailed"
            :item-title="itemTitleByKey"
            :format-date-time="formatDateTime"
            @create="sendEverything"
            @show-again="resend"
            @cancel="checklistApi.cancelRequest"
          />
          <AppButton
            v-if="showsPatientActions && patientCanStillDoSomething"
            class="studies__compact-btn"
            color="primary"
            variant="tonal"
            :loading="emailing"
            :aria-label="t('app.clinical.email.send')"
            :title="t('app.clinical.email.send')"
            @click="openEmailDialog"
          >
            <AppIcon name="mail" />
          </AppButton>
          <AppButton
            class="studies__compact-btn studies__add"
            color="success"
            variant="tonal"
            :aria-label="addLabel"
            :title="addLabel"
            @click="openUpload(null)"
          >
            <AppIcon name="plus" class="studies__add-icon" />
          </AppButton>
        </div>
      </header>

      <section v-for="group in groups" :key="group.key" class="studies__group" :aria-labelledby="`studies-group-${group.key}`">
        <h3 :id="`studies-group-${group.key}`" class="studies__group-title">{{ t(`app.clinical.group.${group.key}`) }}</h3>
        <ul class="studies__list">
          <!-- NEO-231 D2: the Historia clínica is one tile, its sections are tabs. -->
          <li
            v-if="group.key === 'clinicalHistory' && historiaClinica"
            :ref="(el) => setRowRef(HC_TILE_KEY, el)"
            data-testid="hc-tile"
            class="studies__item studies__item--hc"
            :class="[
              `studies__item--${historiaClinica.status}`,
              {
                'studies__item--focus': focusedKey === HC_TILE_KEY,
                'studies__item--arrived': historiaClinica.sections.some((s) => arrivedKeys.has(s.key)),
              },
            ]"
          >
            <span class="studies__rail"><ChecklistStatusIcon :status="historiaClinica.status" /></span>
            <div class="studies__item-content">
              <div class="studies__item-main">
                <div class="studies__item-text">
                  <!-- The group heading already says "Historia clínica": the tile leads with its progress. -->
                  <span class="studies__item-title" data-testid="hc-progress">{{ t("app.clinical.hc.progress", { done: historiaClinica.done, total: historiaClinica.sections.length }) }}</span>
                  <span class="studies__item-status">{{ t("app.clinical.hc.hint") }}</span>
                </div>
                <div v-if="historiaClinica.printable" class="studies__item-actions">
                  <AppButton variant="text" size="small" :loading="printingKey === historiaClinica.printable.key" @click="onPrint(historiaClinica.printable.key)">
                    <template #prepend><AppIcon name="printer" /></template>
                    {{ t("app.clinical.hc.print") }}
                  </AppButton>
                </div>
              </div>
              <!-- CORE-135: the app's one segmented control (the calendar's), each tab with its status. -->
              <AppSegmentedTabs
                class="studies__hc-tabs"
                fit
                :aria-label="t('app.clinical.hc.title')"
                :model-value="activeHcSection?.key ?? ''"
                :options="hcTabOptions(historiaClinica.sections)"
                @update:model-value="(key: string) => (hcTab = key)"
              >
                <template #tab="{ option }">
                  <span class="studies__hc-tab">
                    <ChecklistStatusIcon :status="hcSection(historiaClinica.sections, option.value).status" class="studies__hc-tab-icon" />
                    <span :title="itemTitle(hcSection(historiaClinica.sections, option.value))">{{ option.label }}</span>
                    <span v-if="hasNew(hcSection(historiaClinica.sections, option.value))" class="studies__new">{{ t("app.clinical.new") }}</span>
                  </span>
                </template>
              </AppSegmentedTabs>
              <div v-if="activeHcSection" id="hc-panel" role="tabpanel" class="studies__hc-panel" :aria-labelledby="`hc-tab-${activeHcSection.key}`">
                <ItemBody :item="activeHcSection" />
              </div>
            </div>
          </li>
          <li
            v-for="item in group.items"
            :key="item.key"
            :ref="(el) => setRowRef(item.key, el)"
            class="studies__item"
            :class="[`studies__item--${item.status}`, { 'studies__item--focus': focusedKey === item.key, 'studies__item--arrived': arrivedKeys.has(item.key) }]"
          >
            <span class="studies__rail"><ChecklistStatusIcon :status="item.status" /></span>
            <div class="studies__item-content">
              <ItemBody :item="item" />
            </div>
          </li>
        </ul>
      </section>

      <section v-if="props.category !== 'document' && checklist.other_uploads.length" class="studies__group" aria-labelledby="studies-group-other">
        <h3 id="studies-group-other" class="studies__group-title">{{ t("app.clinical.group.other") }}</h3>
        <ul class="studies__list">
          <li
            v-for="upload in checklist.other_uploads"
            :key="upload.id"
            class="studies__item studies__item--done"
            :class="{ 'studies__item--arrived': arrivedKeys.has(upload.id) }"
          >
            <span class="studies__rail"><ChecklistStatusIcon status="done" /></span>
            <div class="studies__item-content">
              <div class="studies__item-main studies__item-main--result">
                <div class="studies__item-text">
                  <span class="studies__item-title">
                    {{ upload.title }}
                    <span v-if="upload.is_new" class="studies__new">{{ t("app.clinical.new") }}</span>
                  </span>
                  <span class="studies__item-status">{{ t("app.clinical.status.doneOn", { date: formatDate(upload.created_at) }) }}<template v-if="upload.by"> · {{ t("app.clinical.recordedBy", { name: upload.by }) }}</template></span>
                  <span v-if="seenBy(upload)" class="studies__seen-by">
                    <AppIcon name="eye" class="studies__seen-icon" />{{ seenBy(upload) }}
                  </span>
                </div>
                <div class="studies__item-actions">
                  <AppListItemMenu :aria-label="t('app.clinical.action.more', { item: upload.title ?? upload.filename ?? '' })">
                    <VListItem :title="t('app.clinical.action.open')" @click="openOtherUpload(upload)">
                      <template #prepend><AppIcon name="file" /></template>
                    </VListItem>
                    <VListItem v-if="isAdmin" :title="t('app.common.remove')" base-color="error" @click="checklistApi.deleteUpload(upload.id)">
                      <template #prepend><AppIcon name="trash" /></template>
                    </VListItem>
                  </AppListItemMenu>
                </div>
              </div>
              <ChecklistResult class="studies__result" :entry="upload" @open-file="openOtherUpload(upload)" />
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { createReusableTemplate } from "@vueuse/core";
import { AppSegmentedTabs, type AppSegmentedTabOption } from "@ui";
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch, type ComponentPublicInstance } from "vue";
import { useI18n } from "vue-i18n";
import { intlLocale } from "@i18n/language-options";
import AppButton from "../AppButton.vue";
import AppConfirmDialog from "../AppConfirmDialog.vue";
import AppIcon from "../AppIcon.vue";
import AppLoadingState from "../AppLoadingState.vue";
import AppErrorState from "../AppErrorState.vue";
import ClinicalQuestionnaireDialog from "../questionnaire/ClinicalQuestionnaireDialog.vue";
import HistoriaPrintDialog, { type HistoriaPrintSelection } from "./HistoriaPrintDialog.vue";
import QuestionnaireQrDialog from "../questionnaire/QuestionnaireQrDialog.vue";
import QrStatusButton from "../questionnaire/QrStatusButton.vue";
import StudyUploadDialog from "../questionnaire/StudyUploadDialog.vue";
import SendEmailDialog from "../questionnaire/SendEmailDialog.vue";
import ChecklistStatusIcon from "../questionnaire/ChecklistStatusIcon.vue";
import ChecklistResult from "../questionnaire/ChecklistResult.vue";
import AppListItemMenu from "../AppListItemMenu.vue";
import AppSegmentProgress from "../AppSegmentProgress.vue";
import { apiFetch, extractErrorMessage } from "../../composables/useApi";
import { fieldErrorsFromResponse } from "../../composables/useFormErrors";
import type { SubmitDone } from "../../composables/useEntitySubmit";
import { useNotifications } from "../../composables/useNotifications";
import { useAuthStore } from "../../stores/auth";
import {
  usePatientChecklist,
  type ChecklistHistoryEntry,
  type ChecklistItem,
  type ChecklistRecord,
  type ChecklistGroup,
  type ChecklistCategory,
  type EmailSend,
  checklistSegments,
  checklistEntries,
} from "../../composables/usePatientChecklist";
import { useVisiblePolling } from "../../composables/useVisiblePolling";
import { PATIENT_QR_DIALOG, createQrDialogState, openQrLoader } from "../../composables/usePatientQrDialog";
import { sleepStudyFormFields } from "../../config/forms/sleepStudyForm";
import {
  MEDICAL_HISTORY_QUESTIONS,
  ORAL_EXAM_QUESTIONS,
  TMJ_FINDINGS,
  TMJ_SIDES,
  stopBangRisk,
  checklistItemTitle,
  type ClinicalRecordKind,
} from "../../config/questionnaires";
import { HC_SECTION_KEYS, splitHistoriaClinica } from "../../config/historiaClinica";

const FormRenderer = defineAsyncComponent(() => import("../FormRenderer.vue"));
const [DefineItemBody, ItemBody] = createReusableTemplate<{ item: ChecklistItem }>();

/**
 * Documentos + Estudios tabs — the patient's checklist, one panel per tab
 * filtered by `category` (NEO-193; NEO-36 part 2, ADR-024): every
 * document assigned to patients in the Documents admin, grouped consent →
 * patient → doctor → results (polysomnography always last), each with its
 * status, history and actions (QR for the patient, fill, print, upload).
 * One primary action: a single QR for everything the patient still has to
 * do. Health data — the parent only renders this for admin/doctor.
 */
const props = defineProps<{
  patientId: string;
  focusItem?: string | null;
  /** NEO-222: a sleep_study id from the Estudios list — opened as soon as the checklist has it. */
  focusStudy?: string | null;
  /** From the patient record — STOP-Bang works A (age) and G (sex) out from them. */
  dateOfBirth?: string | null;
  gender?: string | null;
  /** NEO-231 D1: the patient card's height — STOP-Bang asks only the weight. */
  heightCm?: number | null;
  /** NEO-153: bumped by the side panel's "QR for the patient" button — opens the everything-QR here, where its status and polling live. */
  qrRequestNonce?: number;
  /** NEO-203: the desktop side panel has the patient QR on every tab, so this tab drops its own QR button (the dialog still opens via qrRequestNonce). */
  hideQrButton?: boolean;
  /** NEO-193: Documentos ("document") or Estudios ("study") — only that tab's items; omitted = everything. */
  category?: ChecklistCategory;
}>();

const { t, locale } = useI18n();
const notifications = useNotifications();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.user?.role === "admin" || authStore.user?.role === "manager");

const checklistApi = usePatientChecklist(() => props.patientId);
const checklist = computed(() => checklistApi.checklist.value);
const items = computed(() => (checklist.value?.items ?? []).filter((item) => !props.category || item.category === props.category));
const waitingCount = computed(() => items.value.filter((i) => i.status === "pending_patient").length);
const summary = computed(() => ({ done: items.value.filter((i) => i.status === "done").length, total: items.value.length }));
/** The patient QR and email only carry documents (consent, questionnaires) — never shown on Estudios. */
const showsPatientActions = computed(() => props.category !== "study");
const addLabel = computed(() => t(props.category === "document" ? "app.clinical.addDocument" : "app.clinical.addStudy"));

/** "clinicalHistory" is the app's own group: the Historia clínica tile (NEO-231 D2), right after the consent. */
type PanelGroup = ChecklistGroup | "clinicalHistory";
const GROUP_ORDER: PanelGroup[] = ["consent", "clinicalHistory", "patient", "doctor", "results"];
const HC_TILE_KEY = "historiaClinica";

const hcSplit = computed(() => splitHistoriaClinica(items.value));
const historiaClinica = computed(() => {
  const { sections, printable } = hcSplit.value;
  if (!sections.length) return null;
  const done = sections.filter((s) => s.status === "done").length;
  const status: ChecklistItem["status"] = done === sections.length ? "done" : sections.some((s) => s.status !== "missing") ? "partial" : "missing";
  return { sections, printable, done, status };
});
/** The open tab: the one the user picked, else the first section still to do. */
const hcTab = ref<string | null>(null);
/** The HC sections as segmented-control options; ids and aria-controls tie each tab to the panel below. */
const hcTabOptions = (sections: ChecklistItem[]): AppSegmentedTabOption[] =>
  sections.map((section) => ({
    value: section.key,
    label: t(`app.clinical.hc.tab.${section.key}`),
    attrs: { id: `hc-tab-${section.key}`, "aria-controls": "hc-panel", "data-section": section.key, class: `studies__hc-tab--${section.status}` },
  }));
const hcSection = (sections: ChecklistItem[], key: string): ChecklistItem => sections.find((section) => section.key === key) ?? sections[0];
const activeHcSection = computed(() => {
  const sections = historiaClinica.value?.sections ?? [];
  return sections.find((s) => s.key === hcTab.value) ?? sections.find((s) => s.status !== "done") ?? sections[0] ?? null;
});
const groups = computed(() =>
  GROUP_ORDER.map((key) => ({
    key,
    items: key === "clinicalHistory" ? [] : hcSplit.value.rest.filter((item) => item.group === key),
  })).filter((g) => g.items.length || (g.key === "clinicalHistory" && historiaClinica.value))
);
/** "partial" = the patient's part is in (STOP-Bang awaiting B-A-N-G) — mirrors the API's bundle selection. */
const patientCanStillDoSomething = computed(() => items.value.some((item) => item.actions.qr && (item.status === "missing" || item.status === "pending_patient")));

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------
const dateLocale = computed(() => intlLocale(locale.value));
// Two-digit day and month everywhere (05/09/2026), the same as on the printed forms.
const formatDate = (value: string) => new Date(value).toLocaleDateString(dateLocale.value, { day: "2-digit", month: "2-digit", year: "numeric" });
const formatDateTime = (value: string) => new Date(value).toLocaleString(dateLocale.value, { dateStyle: "short", timeStyle: "short" });

/** Known items have their own translated title; documents an admin adds later fall back to their manifest label. */
function itemTitle(item: Pick<ChecklistItem, "key" | "label">): string {
  return checklistItemTitle(t, item.key, item.label);
}
function itemTitleByKey(key: string): string {
  const item = items.value.find((i) => i.key === key);
  return item ? itemTitle(item) : key;
}

function statusLine(item: ChecklistItem): string {
  const latest = item.history[0];
  if (item.status === "done" && latest) {
    const who = latest.source === "patient" ? t("app.clinical.source.patient") : latest.by ? t("app.clinical.recordedBy", { name: latest.by }) : "";
    return [t("app.clinical.status.doneOn", { date: formatDate(latest.created_at) }), who].filter(Boolean).join(" · ");
  }
  if (item.key === "polysomnography" && item.status === "partial") return t("app.clinical.status.inProgress");
  if (item.actions.form === "stop_bang" && item.status === "partial") {
    return item.history[0]?.source === "patient" ? t("app.clinical.split.waiting") : t("app.clinical.awaitingBang");
  }
  return t(`app.clinical.status.${item.status}`);
}

function findings(record: ChecklistRecord): string {
  if (record.kind === "stop_bang") {
    return record.score == null
      ? t("app.clinical.awaitingBang")
      : `${t("app.clinical.score", { score: record.score })} · ${t(`app.clinical.risk.${stopBangRisk(record.score)}`)}`;
  }
  if (record.kind === "tmj_exam") {
    const positives = TMJ_FINDINGS.flatMap((f) =>
      TMJ_SIDES.filter((side) => record[`${f.key}_${side}`] === true).map((side) => `${t(f.labelKey)} (${t(`app.clinical.tmj.${side}`)})`)
    );
    if (record.max_opening_mm != null) positives.push(t("app.clinical.tmj.summaryOpening", { mm: record.max_opening_mm }));
    return positives.length ? t("app.clinical.positiveFindings", { list: positives.join(", ") }) : t("app.clinical.noPositiveFindings");
  }
  const questions = record.kind === "medical_history" ? MEDICAL_HISTORY_QUESTIONS : ORAL_EXAM_QUESTIONS;
  const positives = questions.filter((q) => record[q.key] === true).map((q) => t(q.labelKey));
  if (record.kind === "oral_exam" && record.skeletal_class) positives.push(`${t("app.clinical.skeletalClassLabel")} ${record.skeletal_class}`);
  if (record.kind === "medical_history" && record.medical_history_other) positives.push(record.medical_history_other);
  return positives.length ? t("app.clinical.positiveFindings", { list: positives.join(", ") }) : t("app.clinical.noPositiveFindings");
}

function latestSummary(item: ChecklistItem): string | null {
  const latest = item.history[0];
  if (!latest) return null;
  if (latest.record) return findings(latest.record);
  if (latest.sleep_study) return latest.sleep_study.ahi_score != null ? `AHI ${latest.sleep_study.ahi_score}` : null;
  if (latest.type === "upload") return [latest.title, latest.notes].filter(Boolean).join(" — ");
  return null;
}

/**
 * The entry whose result a row shows in place of its buttons — only once the
 * item is done, or STOP-Bang with the patient's S-T-O-P in (Łukasz,
 * 2026-09-25). null → the row keeps its actions.
 */
function resultEntry(item: ChecklistItem): ChecklistHistoryEntry | null {
  const showsResult = item.status === "done" || (item.status === "partial" && item.actions.form === "stop_bang");
  if (!showsResult) return null;
  // A structured result (answers, signature, PSG numbers) beats an attached file — the file stays in the history.
  return (
    item.history.find((e) => e.record || e.type === "consent" || e.sleep_study?.ahi_score != null) ??
    item.history.find((e) => e.type === "upload") ??
    null
  );
}

function entryLine(entry: ChecklistHistoryEntry): string {
  if (entry.record) {
    const who = entry.source === "patient" ? t("app.clinical.source.patient") : (entry.by ?? "");
    return [findings(entry.record), who].filter(Boolean).join(" · ");
  }
  if (entry.type === "consent") return t(entry.source === "patient" ? "app.clinical.history.signedByPatient" : "app.clinical.history.signed");
  if (entry.sleep_study) {
    const status = t(`app.sleepStudies.status.${entry.sleep_study.status.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}`);
    return [status, entry.sleep_study.ahi_score != null ? `AHI ${entry.sleep_study.ahi_score}` : null].filter(Boolean).join(" · ");
  }
  return [entry.title ?? entry.filename, entry.notes].filter(Boolean).join(" — ");
}

// ---------------------------------------------------------------------------
// History expand + deep-link focus (?item=…)
// ---------------------------------------------------------------------------
const expanded = reactive(new Set<string>());
function toggle(key: string) {
  if (expanded.has(key)) expanded.delete(key);
  else expanded.add(key);
}

const rowRefs = new Map<string, HTMLElement>();
function setRowRef(key: string, el: Element | ComponentPublicInstance | null) {
  if (el instanceof HTMLElement) rowRefs.set(key, el);
}
const focusedKey = ref<string | null>(null);
async function highlightItem(key: string | null | undefined) {
  if (!key) return;
  if ((HC_SECTION_KEYS as readonly string[]).includes(key) && historiaClinica.value) {
    hcTab.value = key;
    key = HC_TILE_KEY;
  }
  await nextTick();
  rowRefs.get(key)?.scrollIntoView({ behavior: "smooth", block: "center" });
  focusedKey.value = key;
  setTimeout(() => (focusedKey.value = null), 2400);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
const saving = ref(false);
const printingKey = ref<string | null>(null);

/** The latest oral exam's old ATM yes/no (NEO-231) — shown read-only under a new ATM evaluation. */
const legacyTmjFinding = computed<boolean | null>(() => {
  const answer = checklist.value?.items.find((i) => i.key === "oralExam")?.history.find((h) => h.record)?.record?.has_tmj_finding;
  return typeof answer === "boolean" ? answer : null;
});

const questionnaireDialog = reactive<{
  open: boolean;
  kind: ClinicalRecordKind;
  mode: "create" | "view" | "completeBang";
  record: ChecklistRecord | null;
}>({ open: false, kind: "medical_history", mode: "create", record: null });

function onFill(item: ChecklistItem) {
  if (item.actions.fill === "sleep_study") {
    showSleepStudyAdd.value = true;
    return;
  }
  if (item.actions.form) Object.assign(questionnaireDialog, { open: true, kind: item.actions.form, mode: "create", record: null });
}

function openCompleteBang(item: ChecklistItem) {
  const record = item.history.find((h) => h.record)?.record ?? null;
  Object.assign(questionnaireDialog, { open: true, kind: "stop_bang", mode: "completeBang", record });
}

async function openEntry(item: ChecklistItem, entry: ChecklistHistoryEntry) {
  void checklistApi.markOpened(entry);
  if (entry.record) {
    Object.assign(questionnaireDialog, { open: true, kind: entry.record.kind, mode: "view", record: entry.record });
  } else if (entry.sleep_study) {
    await editSleepStudy(entry.sleep_study.id);
  } else if (entry.file_attachment_id) {
    await checklistApi.openFile(entry.file_attachment_id, entry.sleep_study_id);
  } else if (item.actions.print) {
    await onPrint(item.key);
  }
}

function viewResult(item: ChecklistItem) {
  const entry = resultEntry(item);
  if (entry) void openEntry(item, entry);
}

async function onQuestionnaireSave(answers: Record<string, unknown>) {
  saving.value = true;
  try {
    const ok =
      questionnaireDialog.mode === "completeBang" && questionnaireDialog.record
        ? await checklistApi.completeBang(questionnaireDialog.record.id, answers)
        : await checklistApi.recordQuestionnaire(questionnaireDialog.kind, answers);
    if (ok) questionnaireDialog.open = false;
  } finally {
    saving.value = false;
  }
}

const PRINT_KEY_FOR_FORM: Record<ClinicalRecordKind, string> = {
  medical_history: "medicalHistory",
  oral_exam: "oralExam",
  stop_bang: "stopBang",
  tmj_exam: "tmjExam",
};

/**
 * NEO-260 D7: the Historia clínica asks what to print first (every role); a doctor
 * also signs there (NEO-255 D1). The consent's state sets the dialog's defaults.
 */
const HISTORIA_CLINICA_KEY = "historiaEndo";
const historiaPrintOpen = ref(false);
const isDoctor = computed(() => authStore.user?.role === "doctor");
const consentSignedOn = computed(() => {
  const signed = checklist.value?.items.find((i) => i.key === "informedConsent")?.history.find((h) => h.type === "consent");
  return signed ? formatDate(signed.created_at) : null;
});

async function onPrint(key: string, recordId?: string) {
  if (key === HISTORIA_CLINICA_KEY && !recordId) {
    historiaPrintOpen.value = true;
    return;
  }
  await printNow(key, recordId);
}

async function printNow(key: string, recordId?: string, doctorSignature?: string, include?: { consent: boolean }) {
  printingKey.value = key;
  try {
    await checklistApi.print(key, recordId, doctorSignature, include);
  } finally {
    printingKey.value = null;
  }
}

/** Called inside the dialog's click, so the PDF tab still opens past popup blockers. */
function onHistoriaPrint(selection: HistoriaPrintSelection) {
  historiaPrintOpen.value = false;
  void printNow(HISTORIA_CLINICA_KEY, undefined, selection.signature ?? undefined, { consent: selection.consent });
}

function onPrintRecord() {
  const record = questionnaireDialog.record;
  if (record) void onPrint(PRINT_KEY_FOR_FORM[record.kind], record.id);
}

// QR — one link for everything, or one item. On Documentos the dialog is the
// detail view's (NEO-235): it already shows a loader from the first tap.
const sharedQrDialog = showsPatientActions.value ? inject(PATIENT_QR_DIALOG, null) : null;
const qrDialog = sharedQrDialog ?? createQrDialogState();
const qrRequest = computed(() => checklist.value?.pending_requests.find((r) => r.id === qrDialog.requestId) ?? null);
/**
 * The patient opened the link (or already saved a step, or finished and the
 * link left the pending list) → the QR has done its job: close it (NEO-110).
 * Progress from here on is on the QR status button.
 */
const qrPatientStarted = computed(() => {
  if (!qrDialog.requestId || checklistApi.loading.value) return false;
  const request = qrRequest.value;
  return !request || !!request.opened_at || request.completed_items.length > 0;
});
watch(qrPatientStarted, (started) => {
  if (started) qrDialog.open = false;
});

// The open tab keeps itself current (NEO-173): every 15 s while it is open —
// whether the patient uses a QR shown here, an emailed link or one made on
// another device, and for another doctor's upload too (Łukasz: "open studies
// page → every 15 s"; the side panel and Details card check every 60 s). Only
// while the page is visible, plus once on coming back to it. Each check asks
// for the checklist's fingerprint (tiny, not audited) and reloads only when
// it moved — 60 requests / 15 min per open tab, far under the API's per-IP
// limit even on a clinic Wi-Fi shared with the patient's phone. The open QR
// dialog has its own faster check, below.
const POLL_TAB_MS = 15_000;
useVisiblePolling(() => POLL_TAB_MS, checklistApi.refreshIfChanged);

// What just arrived gets a short highlight (NEO-173) — a row with an entry
// that wasn't there on the previous load. Not on the first load.
const arrivedKeys = reactive(new Set<string>());
let knownEntryIds: Set<string> | null = null;
function flashArrived(key: string) {
  arrivedKeys.add(key);
  setTimeout(() => arrivedKeys.delete(key), 3200); // = the CSS glow's length
}
watch(checklist, (value) => {
  if (!value) return;
  const known = knownEntryIds;
  knownEntryIds = new Set(checklistEntries(value).map((entry) => entry.id));
  if (!known) return;
  for (const item of value.items) if (item.history.some((entry) => !known.has(entry.id))) flashArrived(item.key);
  for (const upload of value.other_uploads) if (!known.has(upload.id)) flashArrived(upload.id);
});
watch(() => props.patientId, () => (knownEntryIds = null));

const hasNew = (item: ChecklistItem) => item.history.some((entry) => entry.is_new);

/** "Seen by Dr. A, Dr. B" — colleagues who already opened this result (NEO-173 B2; from the audit trail). */
function seenBy(entry: ChecklistHistoryEntry | null | undefined): string | null {
  const names = entry?.opened_by?.map((o) => o.name) ?? [];
  return names.length ? t("app.clinical.seenBy", { names: names.join(", ") }) : null;
}

function openOtherUpload(upload: ChecklistHistoryEntry) {
  void checklistApi.markOpened(upload);
  void checklistApi.openFile(upload.id);
}

// Fast check while the QR is on screen (NEO-117): wait 5 s — the patient
// first has to point the camera and open the link — then ask every 2 s
// about this one link, for at most 5 min. Stops the moment the dialog
// closes, so the extra requests only happen while someone is scanning.
const FAST_CHECK_DELAY_MS = 5_000;
const FAST_CHECK_MS = 2_000;
const FAST_CHECK_MAX_MS = 5 * 60_000;
// A steady rhythm (NEO-123): checks start every 2 s on the clock, not 2 s
// after the previous answer came back — waiting for the answer first made
// it ~2.7 s. A check still in flight is never doubled up.
let fastCheckDelay: ReturnType<typeof setTimeout> | null = null;
let fastCheckTimer: ReturnType<typeof setInterval> | null = null;
function stopFastCheck() {
  if (fastCheckDelay) clearTimeout(fastCheckDelay);
  if (fastCheckTimer) clearInterval(fastCheckTimer);
  fastCheckDelay = fastCheckTimer = null;
}
watch(
  () => (qrDialog.open ? qrDialog.requestId : null),
  (requestId) => {
    stopFastCheck();
    if (!requestId) return;
    const stopAt = Date.now() + FAST_CHECK_MAX_MS;
    let inFlight = false;
    const tick = async () => {
      if (Date.now() > stopAt) return stopFastCheck();
      if (inFlight) return;
      inFlight = true;
      const status = await checklistApi.requestStatus(requestId).finally(() => (inFlight = false));
      if (!qrDialog.open || qrDialog.requestId !== requestId) return; // closed or replaced meanwhile
      if (status && (status.opened_at || status.completed_items.length > 0 || status.status !== "pending")) {
        qrDialog.open = false; // the watcher's next run stops the checks
        void checklistApi.load(); // the QR status button picks up the new state
      }
    };
    fastCheckDelay = setTimeout(() => {
      fastCheckTimer = setInterval(tick, FAST_CHECK_MS);
      void tick();
    }, FAST_CHECK_DELAY_MS);
  }
);
onBeforeUnmount(stopFastCheck);

const qrCreating = ref(false);
const qrFailed = ref(false);
async function openQr(items?: string[]) {
  qrCreating.value = true;
  qrFailed.value = false;
  openQrLoader(qrDialog);
  let created: Awaited<ReturnType<typeof checklistApi.createRequest>> = null;
  try {
    created = await checklistApi.createRequest(items);
  } finally {
    qrCreating.value = false;
  }
  qrFailed.value = !created?.url;
  if (!created?.url) {
    qrDialog.open = false;
    return;
  }
  // Closed while loading: the link exists (the status button shows it), just don't pop the QR back up.
  if (!qrDialog.open) return;
  const title =
    created.items.length === 1 ? itemTitleByKey(created.items[0]!) : created.items.map((key) => itemTitleByKey(key)).join(" · ");
  Object.assign(qrDialog, { open: true, title, url: created.url, requestId: created.id });
}
const sendEverything = () => openQr();
watch(
  () => props.qrRequestNonce,
  (nonce, previous) => {
    if (nonce && nonce !== previous) void openQr();
  },
  { immediate: true },
);

/**
 * "Send by email" (NEO-192): a dialog where the doctor picks what the
 * emailed link covers, sees the masked address and the send history with
 * delivery status, and can copy the link right after sending.
 */
const emailing = ref(false);
const emailDialog = reactive<{ open: boolean; recipient: string | null; language: string; sends: EmailSend[]; error: string | null }>({
  open: false,
  recipient: null,
  language: "en",
  sends: [],
  error: null,
});
const emailableItems = computed(() => (checklist.value?.items ?? []).filter((item) => item.actions.qr));
const openEmailKeys = computed(() =>
  emailableItems.value.filter((item) => item.status === "missing" || item.status === "pending_patient").map((item) => item.key)
);
async function refreshEmailSends() {
  const data = await checklistApi.loadEmailSends();
  if (!data) return;
  emailDialog.recipient = data.recipient;
  emailDialog.language = data.language;
  emailDialog.sends = data.sends;
}
async function openEmailDialog() {
  emailDialog.error = null;
  emailDialog.open = true;
  await refreshEmailSends();
}
async function onEmailSend({ items, copyToMe, language }: { items: string[]; copyToMe: boolean; language: string }) {
  emailing.value = true;
  emailDialog.error = null;
  try {
    const result = await checklistApi.sendByEmail({ items, copyToMe, language });
    // Success: the toast confirms and the dialog closes. Failure: it stays open with the reason.
    if (result.ok) emailDialog.open = false;
    else emailDialog.error = result.message;
  } finally {
    emailing.value = false;
  }
}

/** The two halves of a STOP-Bang: S-T-O-P (usually the patient's) and B-A-N-G (always the specialist's). */
function stopBangHalves(item: ChecklistItem): { key: string; label: string; state: "done" | "waiting"; date: string | null }[] {
  const latest = item.history.find((entry) => entry.type === "record")?.record;
  const stopDone = !!latest;
  const bangDone = latest?.score != null;
  const stopBy = latest?.source === "patient" ? t("app.clinical.split.patient") : t("app.clinical.split.stopStaff");
  return [
    { key: "stop", label: stopBy, state: stopDone ? "done" : "waiting", date: latest ? formatDate(latest.created_at) : null },
    { key: "bang", label: t("app.clinical.split.specialist"), state: bangDone ? "done" : "waiting", date: bangDone && latest?.updated_at ? formatDate(String(latest.updated_at)) : null },
  ];
}
const resend = (keys: string[]) => openQr(keys);

// Uploads
const uploadDialog = reactive<{ open: boolean; item: string | null }>({ open: false, item: null });
function openUpload(item: string | null) {
  Object.assign(uploadDialog, { open: true, item });
}
async function onUpload(form: FormData) {
  saving.value = true;
  try {
    if (await checklistApi.upload(form)) uploadDialog.open = false;
  } finally {
    saving.value = false;
  }
}

// Sleep study (the polysomnography item) — the existing form.
const showSleepStudyAdd = ref(false);
const showSleepStudyEdit = ref(false);
const editingSleepStudy = ref<Record<string, unknown> | null>(null);

async function editSleepStudy(id: string) {
  const res = await apiFetch(`/api/v1/sleep-study/${id}`, { handleErrors: false });
  if (!res.ok) return;
  editingSleepStudy.value = (await res.json()) as Record<string, unknown>;
  showSleepStudyEdit.value = true;
}

async function onSleepStudyAdd(data: Record<string, unknown>, done: SubmitDone) {
  const res = await apiFetch("/api/v1/sleep-study", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...data, patient_id: props.patientId }),
  });
  if (res.ok) {
    notifications.show(t("app.sleepStudies.form.success"), "success", undefined, { icon: "nav-sleep-studies" });
    await checklistApi.load();
  }
  // A 400 naming a field is marked in the form (NEO-109); anything else was already toasted by apiFetch.
  done(res.ok, res.ok ? undefined : (await fieldErrorsFromResponse(res)) ?? undefined);
}

async function onSleepStudyEdit(data: Record<string, unknown>, done: SubmitDone) {
  const id = editingSleepStudy.value?.id;
  if (typeof id !== "string") return done(false);
  const res = await apiFetch(`/api/v1/sleep-study/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (res.ok) {
    notifications.show(t("app.sleepStudies.form.editSuccess"), "success", undefined, { icon: "nav-sleep-studies" });
    await checklistApi.load();
  }
  // A 400 naming a field is marked in the form (NEO-109); anything else was already toasted by apiFetch.
  done(res.ok, res.ok ? undefined : (await fieldErrorsFromResponse(res)) ?? undefined);
}

// Deleting a sleep study (kept from the pre-checklist panel) — from its history entry, confirmed first.
const deleteSleepStudy = reactive<{ open: boolean; id: string | null; loading: boolean }>({ open: false, id: null, loading: false });
function askDeleteSleepStudy(id: string) {
  Object.assign(deleteSleepStudy, { open: true, id });
}
async function onConfirmDeleteSleepStudy() {
  if (!deleteSleepStudy.id) return;
  deleteSleepStudy.loading = true;
  try {
    const res = await apiFetch(`/api/v1/sleep-study/${deleteSleepStudy.id}`, { method: "DELETE", handleErrors: false });
    if (res.ok) {
      notifications.show(t("app.sleepStudies.deleteSuccess"), "success", undefined, { icon: "nav-sleep-studies" });
      Object.assign(deleteSleepStudy, { open: false, id: null });
      await checklistApi.load();
    } else {
      const bodyText = await res.text().catch(() => "");
      // The confirm dialog stays open on failure — its button is the retry.
      notifications.show(extractErrorMessage(bodyText) || t("app.sleepStudies.errorDelete"), "error", undefined, { icon: "nav-sleep-studies" });
    }
  } finally {
    deleteSleepStudy.loading = false;
  }
}

onMounted(async () => {
  await checklistApi.load();
  await highlightItem(props.focusItem);
  await openFocusedStudy(props.focusStudy);
});
watch(() => props.focusStudy, (id) => openFocusedStudy(id));

async function openFocusedStudy(id: string | null | undefined) {
  if (!id) return;
  for (const item of items.value) {
    const entry = item.history.find((e) => e.sleep_study?.id === id);
    if (!entry) continue;
    await openEntry(item, entry);
    await highlightItem(item.key);
    return;
  }
}
watch(() => props.patientId, () => checklistApi.load());
watch(() => props.focusItem, (key) => highlightItem(key));
</script>

<style scoped>
.studies {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.studies__header {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
}
/* NEO-127: full width on phone (the header wraps, the bar gets its own line); capped beside the buttons on desktop. */
.studies__progress {
  flex: 1 1 260px;
}
@media (min-width: 1025px) {
  .studies__progress {
    max-width: 360px;
  }
}
.studies__header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
/* NEO-127: email and "add study" are square icon buttons everywhere (the
   aria-label and hover title keep the name); the QR status matches the corners. */
.studies__compact-btn {
  flex: none;
  width: var(--pwa-btn-min-height, 44px);
  height: var(--pwa-btn-min-height, 44px) !important;
  min-width: 0 !important;
  padding-inline: 0 !important;
  border-radius: var(--pwa-radius) !important;
}
.studies__header .studies__qr {
  border-radius: var(--pwa-radius);
}
.studies__add-icon {
  stroke-width: 2.6;
}
/* Tablet and desktop: bar, QR status and the icon buttons on one line; on a
   narrow tablet the QR label is cut with "…" rather than wrapping. */
@media (min-width: 601px) {
  .studies__header {
    flex-wrap: nowrap;
  }
  .studies__progress {
    min-width: 160px;
  }
  .studies__header-actions {
    flex: 0 1 auto;
    flex-wrap: nowrap;
    min-width: 0;
  }
  .studies__qr {
    min-width: 0;
  }
  .studies__qr :deep(.qr-status__title) {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
/* Phone (NEO-93, NEO-180): one row — the QR status takes the width left by the email and "add study" icons. */
@media (max-width: 600px) {
  .studies__header-actions {
    width: 100%;
    flex-wrap: nowrap;
  }
  .studies__qr {
    flex: 1 1 auto;
    min-width: 0;
  }
  /* Nothing left for the patient → no QR button: what's left moves to the end of the row. */
  .studies__header-actions:not(:has(.studies__qr)) {
    justify-content: flex-end;
  }
}

.studies__group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.studies__group-title {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.studies__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* Status rail (Łukasz, 2026-09-25, variant C): the left column carries the
   status icon and color; the tile itself stays neutral, so a done item reads
   at a glance without the whole list lighting up. */
.studies__item {
  display: grid;
  grid-template-columns: 44px 1fr;
  border-radius: var(--pwa-radius);
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  overflow: hidden;
  transition: box-shadow 0.3s ease;
}
.studies__rail {
  display: grid;
  place-items: center;
  border-right: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  background: rgba(var(--v-theme-on-surface), 0.03);
}
.studies__item--done .studies__rail {
  background: rgba(var(--v-theme-success), 0.1);
  border-right-color: rgba(var(--v-theme-success), 0.35);
}
.studies__item--pending_patient .studies__rail,
.studies__item--partial .studies__rail {
  background: rgba(var(--v-theme-warning), 0.12);
  border-right-color: rgba(var(--v-theme-warning), 0.35);
}
.studies__item--focus {
  box-shadow: 0 0 0 3px rgba(var(--v-theme-primary), 0.45);
}
/*
 * NEO-173: something just arrived in this row — the whole tile (rail
 * included) lights up green with a halo, holds, then fades out. The tint is
 * an overlay so it covers the rail's own background too.
 */
.studies__item--arrived {
  position: relative;
  border-color: rgb(var(--v-theme-success));
  animation: studies-arrived-halo 3.2s ease-out;
}
.studies__item--arrived::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: rgb(var(--v-theme-success));
  animation: studies-arrived-tint 3.2s ease-out forwards;
}
@keyframes studies-arrived-halo {
  0%,
  45% {
    box-shadow: 0 0 0 2px rgba(var(--v-theme-success), 0.55), 0 0 18px 2px rgba(var(--v-theme-success), 0.45);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(var(--v-theme-success), 0), 0 0 0 0 rgba(var(--v-theme-success), 0);
  }
}
@keyframes studies-arrived-tint {
  0%,
  45% {
    opacity: 0.16;
  }
  100% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .studies__item--arrived {
    animation: none;
    box-shadow: 0 0 0 2px rgba(var(--v-theme-success), 0.55);
  }
  .studies__item--arrived::after {
    animation: none;
    opacity: 0.12;
  }
}
/* NEO-173 B2: who of my colleagues already opened it. */
.studies__seen-by {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.studies__seen-icon {
  width: 14px;
  height: 14px;
}
/* NEO-173: "Nuevo" — added by someone else, not yet opened by me. */
.studies__new {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 8px;
  border-radius: 999px;
  vertical-align: 1px;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
}
.studies__item-content {
  min-width: 0;
  padding: 12px 16px;
}
.studies__result {
  margin-top: 8px;
}

.studies__item-main {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px 12px;
}
/* With a result the only action is ⋯ (+ "Complete B-A-N-G"): keep it top-right, even on a phone. */
.studies__item-main--result {
  flex-wrap: nowrap;
}
.studies__item-main--result .studies__item-text {
  flex-basis: auto;
}
.studies__item-text {
  display: flex;
  flex-direction: column;
  flex: 1 1 240px;
  min-width: 0;
}
.studies__item-title {
  font-weight: 600;
  font-size: 0.9375rem;
}
.studies__item-status {
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
.studies__item-summary {
  margin-top: 2px;
  font-size: 0.875rem;
}
.studies__item-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  margin-left: auto;
}
/* Touch target for the text buttons only, from the app-wide token (44px on
   phones). Icon buttons (the row's ⋮ menu) keep their own square size — a
   forced height on them turned the round button into an oval on desktop. */
.studies__item-actions :deep(.v-btn:not(.v-btn--icon)) {
  min-height: var(--pwa-btn-min-height, 44px);
}

.studies__history-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
  padding: 4px 0;
  min-height: 32px;
  border: none;
  background: none;
  cursor: pointer;
  color: rgb(var(--v-theme-primary));
  font-size: 0.8125rem;
}
.studies__history-toggle :deep(svg) {
  width: 16px;
  height: 16px;
}
.studies__history {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.studies__history li {
  display: flex;
  align-items: center;
  gap: 4px;
}
.studies__history-entry {
  display: flex;
  gap: 12px;
  flex: 1;
  padding: 6px 8px;
  border: none;
  border-radius: 6px;
  background: none;
  text-align: left;
  cursor: pointer;
  font-size: 0.8125rem;
  color: inherit;
}
.studies__history-entry:hover,
.studies__history-entry:focus-visible {
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.studies__history-date {
  font-weight: 600;
  white-space: nowrap;
}

/* STOP-Bang's two halves (patient S-T-O-P / specialist B-A-N-G), each with its own state. */
.studies__split {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}
.studies__split-half {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 10px 2px 6px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 500;
}
.studies__split-half small {
  font-weight: 400;
  opacity: 0.8;
}
.studies__split-half--done {
  background: rgba(var(--v-theme-success), 0.12);
  color: rgb(var(--v-theme-success-ink));
}
.studies__split-half--waiting {
  background: rgba(var(--v-theme-warning), 0.14);
  color: rgb(var(--v-theme-on-surface));
}
.studies__split-icon {
  width: 14px;
  height: 14px;
}

/* NEO-231 D2: the Historia clínica tile — sections as tabs, the open one's row underneath. */
.studies__hc-tabs {
  margin-top: 12px;
}
.studies__hc-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.studies__hc-tab-icon {
  width: 16px;
  height: 16px;
  flex: none;
}
.studies__hc-panel {
  padding-top: 12px;
}
</style>
