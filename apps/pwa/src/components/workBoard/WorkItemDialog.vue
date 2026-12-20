<template>
  <AppFormDialog
    :model-value="open"
    :title="session.creating ? t('workBoard.dialog.newTitle') : (session.key ?? '')"
    max-width="760"
    fill
    @update:model-value="(v: boolean) => !v && emit('close')"
    @close="emit('close')"
    @after-leave="onAfterLeave"
  >
    <!-- CORE-586: under the header, outside the scroll, so it shows wherever the form is scrolled. -->
    <template #header-extra>
      <div v-if="readOnly || saveFailure" class="work-dialog__feedback">
        <WorkReadOnlyNotice v-if="readOnly" />
        <VAlert v-if="saveFailure" type="error" variant="tonal" density="compact" closable data-testid="work-item-save-failure" :text="saveFailure" @click:close="saveFailure = ''" />
      </div>
    </template>
    <AppSkeletonLines v-if="!session.creating && !current && !loadFailure" :lines="5" />
    <AppErrorState
      v-else-if="!session.creating && !current"
      :error="loadFailure"
      :refresh-label="t('app.errorState.refresh')"
      @refresh="load"
    />
    <div
      v-else
      class="work-dialog"
      :class="{ 'work-dialog--dragging': dragging }"
      data-testid="work-item-dialog"
      @paste="onPaste"
      @dragover.prevent="dragging = true"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <!-- CORE-588: on a phone one dictated note is enough; the AI drafts the fields below and the admin checks them. -->
      <div
        v-if="session.creating"
        class="work-dialog__note pwa-glass-panel"
        data-testid="work-item-note-box"
      >
        <div v-if="voice.enabled.value" class="work-dialog__mic" data-testid="work-item-mic-box">
          <button
            type="button"
            class="work-dialog__mic-btn"
            :class="{ 'work-dialog__mic-btn--on': voice.state.value === 'listening' }"
            :disabled="readOnly || drafting || voice.state.value === 'working'"
            :aria-pressed="voice.state.value === 'listening'"
            :aria-label="micCaption"
            data-testid="work-item-mic"
            @click="toggleMic"
          >
            <VIcon :icon="voice.state.value === 'listening' ? 'mdi-stop' : 'mdi-microphone'" size="36" />
          </button>
          <p class="work-dialog__mic-caption" :class="{ 'work-dialog__mic-caption--error': voice.state.value === 'denied' || voice.state.value === 'error' }" aria-live="polite">{{ micCaption }}</p>
          <p class="work-dialog__mic-or">{{ t("workBoard.draft.mic.or") }}</p>
        </div>
        <VTextarea
          v-model="note"
          :placeholder="t('workBoard.draft.placeholder')"
          :aria-label="t('workBoard.draft.label')"
          :disabled="readOnly || drafting"
          :maxlength="NOTE_MAX"
          variant="outlined"
          rows="3"
          auto-grow
          hide-details
          data-testid="work-item-note"
        />
        <VAlert
          v-if="draftRestored"
          type="info"
          variant="tonal"
          density="compact"
          data-testid="work-item-draft-restored"
          :text="t('workBoard.draftSaved.restored')"
        >
          <template #append>
            <AppButton variant="text" size="small" data-testid="work-item-draft-discard" @click="discardDraft">
              {{ t("workBoard.draftSaved.discard") }}
            </AppButton>
          </template>
        </VAlert>
        <VAlert
          v-if="draftFailure"
          type="warning"
          variant="tonal"
          density="compact"
          closable
          data-testid="work-item-draft-failure"
          :text="draftFailure"
          @click:close="draftFailure = ''"
        />
        <VBtn
          variant="tonal"
          size="small"
          prepend-icon="mdi-creation-outline"
          :loading="drafting"
          :disabled="readOnly || !note.trim()"
          data-testid="work-item-draft"
          @click="draftFromNote"
        >
          {{ t("workBoard.draft.action") }}
        </VBtn>
      </div>

      <VTextarea
        v-model="form.title"
        class="work-dialog__title"
        :placeholder="t('workBoard.field.title')"
        :aria-label="t('workBoard.field.title')"
        :maxlength="TITLE_MAX"
        variant="plain"
        rows="1"
        auto-grow
        hide-details
        :autofocus="!readOnly"
        data-testid="work-item-title"
        @keydown.enter.prevent
      />

      <div class="work-dialog__chips" data-testid="work-item-chips">
        <VMenu v-for="chip in listChips" :key="chip.name">
          <template #activator="{ props: activator }">
            <VChip
              v-bind="activator"
              variant="tonal"
              size="small"
              :class="{ 'work-dialog__chip--tinted': chip.tone }"
              :style="chip.tone ? { '--chip-tone': chip.tone } : undefined"
              :data-testid="`work-item-${chip.name}`"
            >
              <template #prepend>
                <WorkStatusGlyph v-if="chip.name === 'status'" :status="form.status" :size="14" class="work-dialog__chip-mark" />
                <WorkPriorityMark v-else-if="chip.name === 'priority'" :priority="form.priority" :size="14" class="work-dialog__chip-mark" />
                <VIcon v-else :icon="chip.icon" start />
              </template>
              {{ chip.label }}
            </VChip>
          </template>
          <VList density="compact" :data-testid="`work-item-${chip.name}-menu`">
            <template v-for="option in chip.options" :key="String(option.value)">
              <VListSubheader v-if="option.group" data-testid="work-item-menu-group">{{ option.group }}</VListSubheader>
              <VListItem :title="option.title" :active="option.value === chip.value" @click="chip.select(option.value)">
                <template v-if="option.status || option.priority !== undefined" #prepend>
                  <WorkStatusGlyph v-if="option.status" :status="option.status" class="work-dialog__menu-mark" />
                  <WorkPriorityMark v-else-if="option.priority !== undefined" :priority="option.priority" class="work-dialog__menu-mark" />
                </template>
              </VListItem>
            </template>
          </VList>
        </VMenu>

        <VMenu :close-on-content-click="false">
          <template #activator="{ props: activator }">
            <VChip v-bind="activator" prepend-icon="mdi-calendar-outline" variant="tonal" size="small" data-testid="work-item-due">
              {{ form.due_date ? formatDueDate(form.due_date) : t("workBoard.dialog.noDueDate") }}
            </VChip>
          </template>
          <VCard class="work-dialog__due-menu">
            <VTextField
              v-model="form.due_date"
              type="date"
              :label="t('workBoard.field.due_date')"
              variant="outlined"
              hide-details
              data-testid="work-item-due-input"
            />
            <AppButton variant="text" size="small" :disabled="!form.due_date" @click="form.due_date = ''">
              {{ t("workBoard.dialog.clearDueDate") }}
            </AppButton>
          </VCard>
        </VMenu>

        <VChip
          v-if="canHold"
          :prepend-icon="held ? 'mdi-pause-circle' : 'mdi-pause-circle-outline'"
          :variant="held ? 'flat' : 'tonal'"
          :color="held ? 'primary' : undefined"
          size="small"
          :aria-pressed="held"
          :title="t('workBoard.hold.hint')"
          data-testid="work-item-hold"
          @click="toggleHold"
        >
          {{ t(held ? "workBoard.hold.on" : "workBoard.hold.off") }}
        </VChip>

        <VChip
          v-if="git"
          :prepend-icon="GIT_ICONS[git]"
          variant="outlined"
          size="small"
          :title="current?.git_sha ? t('workBoard.git.commit', { sha: current.git_sha.slice(0, 7) }) : undefined"
          data-testid="work-item-git"
        >
          {{ t(`workBoard.git.${git}`) }}
        </VChip>

        <VChip
          v-if="verify"
          :prepend-icon="VERIFY_ICONS[verify]"
          :color="verify === 'fail' ? 'error' : undefined"
          variant="outlined"
          size="small"
          data-testid="work-item-verify"
        >
          {{ t(`workBoard.verify.${verify}`) }}
        </VChip>

        <VMenu v-if="developmentCount">
          <template #activator="{ props: activator }">
            <VChip v-bind="activator" prepend-icon="mdi-source-branch" variant="tonal" size="small" data-testid="work-item-development">
              {{ t("workBoard.dialog.development") }} · {{ developmentCount }}
            </VChip>
          </template>
          <VList density="compact">
            <VListItem
              v-for="link in current?.links ?? []"
              :key="link.url"
              :href="link.url"
              target="_blank"
              rel="noopener"
              :title="link.title || t(`workBoard.link.${link.kind}`)"
              :subtitle="t(`workBoard.link.${link.kind}`)"
            />
            <VListItem v-if="current?.branch" :title="current.branch" class="work-dialog__branch" />
          </VList>
        </VMenu>

        <WorkLabelPicker v-model="form.labels" :labels="labels" />
      </div>

      <!-- CORE-195: screenshots pasted or dropped here show inline, where they were put. -->
      <WorkMarkdownEditor
        ref="problemEditor"
        v-model="form.problem"
        :images="inlineImages"
        :placeholder="t('workBoard.dialog.descriptionPlaceholder')"
        :aria-label="t('workBoard.field.problem')"
        data-testid="work-item-problem"
        @files="onEditorFiles"
        @preview="previewInline"
      />

      <div v-for="name in SECTION_FIELDS" v-show="shown[name]" :key="name" class="work-dialog__section">
        <span class="work-dialog__label">{{ t(`workBoard.field.${name}`) }}</span>
        <!-- CORE-195: Done when is a task list, ticked here and counted on the card. -->
        <div v-if="name === 'done_when' && showChecklist" class="work-dialog__checklist" data-testid="work-item-checklist">
          <VCheckbox
            v-for="task in checklist"
            :key="task.line"
            :model-value="task.done"
            :label="task.text"
            density="compact"
            hide-details
            data-testid="work-item-check"
            @update:model-value="form.done_when = toggleChecklistLine(form.done_when, task.line)"
          />
          <AppButton variant="text" size="small" prepend-icon="mdi-pencil-outline" data-testid="work-item-checklist-edit" @click="editingChecklist = true">
            {{ t("workBoard.dialog.editChecklist") }}
          </AppButton>
        </div>
        <VTextarea
          v-else
          v-model="form[name]"
          :placeholder="name === 'done_when' ? t('workBoard.dialog.checklistPlaceholder') : undefined"
          :aria-label="t(`workBoard.field.${name}`)"
          :autofocus="name === 'done_when' && editingChecklist"
          :maxlength="BODY_MAX"
          variant="outlined"
          rows="2"
          auto-grow
          hide-details
          :data-testid="`work-item-${name}`"
          @focus="name === 'done_when' && (checklistBefore = form.done_when)"
          @blur="name === 'done_when' && finishChecklist()"
        />
      </div>

      <div class="work-dialog__tools">
        <AppButton
          v-for="name in hiddenSections"
          :key="name"
          variant="text"
          size="small"
          prepend-icon="mdi-plus"
          :data-testid="`work-item-add-${name}`"
          @click="shown[name] = true"
        >
          {{ t(`workBoard.field.${name}`) }}
        </AppButton>
        <VSpacer />
        <AppButton variant="text" size="small" prepend-icon="mdi-paperclip" data-testid="work-item-attach" @click="itemPicker?.click()">
          {{ t("workBoard.dialog.attach") }}
        </AppButton>
        <input
          ref="itemPicker"
          type="file"
          class="work-dialog__picker"
          :accept="WORK_ATTACHMENT_ACCEPT"
          multiple
          data-testid="work-item-file"
          @change="onPick($event, 'item')"
        />
      </div>

      <ul v-if="itemAttachments.length || stripQueue.length" class="work-dialog__files" data-testid="work-item-attachments">
        <li v-for="file in itemAttachments" :key="file.id" class="work-dialog__file" data-testid="work-item-attachment">
          <button type="button" class="work-dialog__thumb" :aria-label="file.filename" @click="openAttachment(file)">
            <img v-if="isImage(file.mime_type) && urls[file.id]" :src="urls[file.id]" :alt="file.filename" />
            <VIcon v-else :icon="isImage(file.mime_type) ? 'mdi-image-outline' : isVideo(file.mime_type) ? 'mdi-video-outline' : 'mdi-file-pdf-box'" size="28" />
          </button>
          <span class="work-dialog__file-name">{{ file.filename }}</span>
          <button
            type="button"
            class="work-dialog__file-remove"
            :aria-label="t('workBoard.dialog.removeAttachment', { name: file.filename })"
            @click="removeAttachment(file)"
          >
            <VIcon icon="mdi-close" size="16" />
          </button>
        </li>
        <li v-for="file in stripQueue" :key="`p${file.id}`" class="work-dialog__file work-dialog__file--pending" data-testid="work-item-pending">
          <span class="work-dialog__thumb">
            <img v-if="file.preview" :src="file.preview" :alt="file.file.name" />
            <VIcon v-else :icon="isVideo(file.file.type) ? 'mdi-video-outline' : 'mdi-file-pdf-box'" size="28" />
            <AppSpinner v-if="uploading.has(file.id)" class="work-dialog__thumb-spinner" size="20" width="2" />
          </span>
          <span class="work-dialog__file-name">{{ file.file.name }}</span>
          <button
            v-if="file.preview"
            type="button"
            class="work-dialog__file-remove work-dialog__file-draw"
            :aria-label="t('workBoard.markup.draw', { name: file.file.name })"
            data-testid="work-item-draw"
            @click="markup = file"
          >
            <VIcon icon="mdi-draw" size="16" />
          </button>
          <button
            type="button"
            class="work-dialog__file-remove"
            :aria-label="t('workBoard.dialog.removeAttachment', { name: file.file.name })"
            @click="itemQueue.remove(file.id)"
          >
            <VIcon icon="mdi-close" size="16" />
          </button>
        </li>
      </ul>
      <p v-if="rejectionText" class="work-dialog__rejected" role="alert" data-testid="work-item-rejected">{{ rejectionText }}</p>
      <p v-else class="work-dialog__hint">{{ t(dragging ? "workBoard.dialog.dropHere" : "workBoard.dialog.attachHint") }}</p>

      <div v-if="beforeAfterRows.length && !session.creating" class="work-dialog__section" data-testid="work-item-before-after">
        <span class="work-dialog__label">{{ t("workBoard.beforeAfter.title") }}</span>
        <ul class="work-dialog__verify-rows">
          <li v-for="(row, index) in beforeAfterRows" :key="index" class="work-dialog__verify-row" data-testid="work-item-before-after-row">{{ row }}</li>
        </ul>
      </div>

      <div v-if="(acMap.length || missingTests.length) && !session.creating" class="work-dialog__section" data-testid="work-item-ac-map">
        <span class="work-dialog__label">{{ t("workBoard.acMap.title") }}</span>
        <p v-if="missingTests.length" class="work-dialog__rejected" role="alert" data-testid="work-item-missing-tests">
          {{ t("workBoard.acMap.missing", { acs: missingTests.join(", ") }) }}
        </p>
        <ul class="work-dialog__verify-rows">
          <li v-for="entry in acMap" :key="entry.ac" class="work-dialog__verify-row" data-testid="work-item-ac-row">
            <span>{{ entry.ac }}</span>
            <span v-if="!entry.tests.length" class="work-dialog__hint">{{ t("workBoard.acMap.noTests") }}</span>
            <ul v-else class="work-dialog__verify-rows">
              <li v-for="(test, index) in entry.tests" :key="index" class="work-dialog__verify-row" :data-status="test.status" data-testid="work-item-ac-test">
                <VIcon :icon="AC_TEST_ICONS[test.status]" size="16" :aria-label="t(`workBoard.acMap.status.${test.status}`)" />
                <span>{{ test.name }}</span>
                <span v-if="test.file" class="work-dialog__hint">{{ test.file }}</span>
              </li>
            </ul>
          </li>
        </ul>
      </div>

      <div v-if="verify && !session.creating" class="work-dialog__section" data-testid="work-item-verify-section">
        <span class="work-dialog__label">{{ t("workBoard.verify.title") }}</span>
        <ul v-if="current?.verify_results?.length" class="work-dialog__verify-rows" data-testid="work-item-verify-rows">
          <li v-for="(row, index) in current.verify_results" :key="index" class="work-dialog__verify-row" :data-status="row.status" data-testid="work-item-verify-row">
            <VIcon
              :icon="row.status === 'pass' ? 'mdi-check-circle-outline' : 'mdi-close-circle-outline'"
              :color="row.status === 'pass' ? 'success' : 'error'"
              size="16"
              :aria-label="t(row.status === 'pass' ? 'workBoard.verify.rowPass' : 'workBoard.verify.rowFail')"
            />
            <span>{{ row.ac }}</span>
            <span class="work-dialog__hint">{{ row.test }}</span>
          </li>
        </ul>
        <div class="work-dialog__verify-actions">
          <a v-if="current?.verify_run_url" :href="current.verify_run_url" target="_blank" rel="noopener" data-testid="work-item-verify-run">{{ t("workBoard.verify.openRun") }}</a>
          <span v-if="current?.fix_item" data-testid="work-item-verify-fix">{{ t("workBoard.verify.fixTicket", { key: current.fix_item }) }}</span>
          <VBtn
            v-if="verify !== 'pending'"
            size="small"
            variant="text"
            :loading="rerunning"
            data-testid="work-item-verify-rerun"
            @click="rerun"
          >
            {{ t("workBoard.verify.rerun") }}
          </VBtn>
        </div>
      </div>

      <div v-if="!session.creating" class="work-dialog__section">
        <span class="work-dialog__label">{{ t("workBoard.dialog.history") }}</span>
        <AppSkeletonLines v-if="!loaded" :lines="2" data-testid="work-item-history-skeleton" />
        <template v-else>
          <ol class="work-dialog__events" data-testid="work-item-events">
            <li v-for="event in loaded.events" :key="event.id" class="work-dialog__event">
              <span class="work-dialog__event-meta">
                {{ actorLabel(event) }} · {{ formatRelativeTime(event.created_at, locale) }}
              </span>
              <I18nT v-if="event.kind === 'status'" keypath="workBoard.event.status" tag="span" class="work-dialog__event-move" scope="global">
                <template #from>
                  <span class="work-dialog__event-status"><WorkStatusGlyph :status="event.from_status ?? 'backlog'" :size="14" />{{ t(`workBoard.status.${event.from_status ?? "backlog"}`) }}</span>
                </template>
                <template #to>
                  <span class="work-dialog__event-status"><WorkStatusGlyph :status="event.to_status ?? 'backlog'" :size="14" />{{ t(`workBoard.status.${event.to_status ?? "backlog"}`) }}</span>
                </template>
              </I18nT>
              <I18nT v-else-if="event.kind === 'created'" keypath="workBoard.event.created" tag="span" class="work-dialog__event-move" scope="global">
                <template #status>
                  <span class="work-dialog__event-status"><WorkStatusGlyph :status="event.to_status ?? 'backlog'" :size="14" />{{ t(`workBoard.status.${event.to_status ?? "backlog"}`) }}</span>
                </template>
              </I18nT>
              <span v-else class="work-dialog__event-text">{{ eventText(event) }}</span>
              <span v-if="attachmentsOf(event.id).length" class="work-dialog__event-files">
                <button
                  v-for="file in attachmentsOf(event.id)"
                  :key="file.id"
                  type="button"
                  class="work-dialog__thumb work-dialog__thumb--small"
                  :aria-label="file.filename"
                  @click="openAttachment(file)"
                >
                  <img v-if="isImage(file.mime_type) && urls[file.id]" :src="urls[file.id]" :alt="file.filename" />
                  <VIcon v-else :icon="isImage(file.mime_type) ? 'mdi-image-outline' : 'mdi-file-pdf-box'" size="20" />
                </button>
              </span>
            </li>
          </ol>
          <div class="work-dialog__comment" data-comment-box>
            <VTextarea
              v-model="comment"
              :label="t('workBoard.dialog.comment')"
              variant="outlined"
              rows="1"
              auto-grow
              hide-details
              data-testid="work-item-comment"
            />
            <AppButton
              icon="mdi-paperclip"
              variant="text"
              size="small"
              :aria-label="t('workBoard.dialog.attachComment')"
              data-testid="work-item-comment-attach"
              @click="commentPicker?.click()"
            />
            <input
              ref="commentPicker"
              type="file"
              class="work-dialog__picker"
              :accept="WORK_ATTACHMENT_ACCEPT"
              multiple
              @change="onPick($event, 'comment')"
            />
            <AppButton variant="tonal" :loading="commenting" :disabled="!canComment" data-testid="work-item-comment-send" @click="sendComment">
              {{ t("workBoard.dialog.send") }}
            </AppButton>
          </div>
          <ul v-if="commentQueue.pending.value.length" class="work-dialog__files" data-testid="work-item-comment-pending">
            <li v-for="file in commentQueue.pending.value" :key="file.id" class="work-dialog__file work-dialog__file--pending">
              <span class="work-dialog__thumb work-dialog__thumb--small">
                <img v-if="file.preview" :src="file.preview" :alt="file.file.name" />
                <VIcon v-else icon="mdi-file-pdf-box" size="20" />
              </span>
              <span class="work-dialog__file-name">{{ file.file.name }}</span>
              <button
                type="button"
                class="work-dialog__file-remove"
                :aria-label="t('workBoard.dialog.removeAttachment', { name: file.file.name })"
                @click="commentQueue.remove(file.id)"
              >
                <VIcon icon="mdi-close" size="16" />
              </button>
            </li>
          </ul>
        </template>
      </div>

      <!-- CORE-202: an image opens here, full screen, instead of in a new tab. -->
      <AppFormDialog :model-value="!!preview" :title="preview?.alt" max-width="96vw" @update:model-value="preview = null" @close="preview = null">
        <div v-if="preview" class="work-dialog__preview" data-testid="work-image-preview">
          <img :src="preview.url" :alt="preview.alt" :title="t('workBoard.image.closePreview')" @click="preview = null" />
        </div>
      </AppFormDialog>
      <WorkImageMarkup v-if="markup" :file="markup.file" @cancel="markup = null" @save="onMarked" />
    </div>
    <template #actions>
      <p v-if="approvedText" class="work-dialog__rejected" role="alert" data-testid="work-item-approved-blocker">{{ approvedText }}</p>
      <VSpacer />
      <AppButton variant="text" @click="emit('close')">{{ t("app.common.close") }}</AppButton>
      <AppButton color="primary" variant="flat" :loading="saving" :disabled="!canSave" data-testid="work-item-save" @click="save">
        {{ session.creating ? t("workBoard.dialog.create") : t("workBoard.dialog.save") }}
      </AppButton>
    </template>
  </AppFormDialog>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, reactive, ref, watch } from "vue";
import { APP_VERSION_KEY, formatAppNumber } from "@stores";
import { useVoiceInput } from "../../composables/useVoiceInput";
import { useI18n } from "vue-i18n";
import AppFormDialog from "../AppFormDialog.vue";
import AppButton from "../AppButton.vue";
import AppSpinner from "../AppSpinner.vue";
import AppSkeletonLines from "../AppSkeletonLines.vue";
import AppErrorState from "../AppErrorState.vue";
import WorkReadOnlyNotice from "./WorkReadOnlyNotice.vue";
import { useNotifications } from "../../composables/useNotifications";
import {
  GIT_ICONS,
  VERIFY_ICONS,
  AC_TEST_ICONS,
  verifyMarker,
  rerunWorkVerify,
  HOLD_LABEL,
  WORK_PRIORITIES,
  WORK_STATUS_OPTIONS,
  gitMarker,
  addWorkItemComment,
  approvedBlocker,
  createWorkItem,
  deleteWorkAttachment,
  draftWorkItem,
  fetchAttachmentUrl,
  fetchWorkItem,
  fetchWorkPeople,
  patchWorkItem,
  asChecklist,
  shownLabels,
  checklistLines,
  toggleChecklistLine,
  uploadWorkAttachment,
  workFailureReason,
  type WorkItemDetail,
} from "../../composables/useWorkBoard";
import { WORK_ATTACHMENT_ACCEPT, filesFromTransfer, isImage, isVideo, usePendingAttachments, type PendingAttachment } from "../../composables/useWorkAttachments";
import { clearWorkDraft, loadWorkDraft, saveWorkDraft } from "../../composables/useWorkDraft";
import { currentCaptureContext, withCaptureContext } from "../../composables/useWorkCaptureContext";
import WorkImageMarkup from "./WorkImageMarkup.vue";
import { haptic } from "../../composables/useHaptics";
import WorkMarkdownEditor from "./WorkMarkdownEditor.vue";
import WorkLabelPicker from "./WorkLabelPicker.vue";
import WorkStatusGlyph from "./WorkStatusGlyph.vue";
import WorkPriorityMark from "./WorkPriorityMark.vue";
import { WORK_STATUS_GROUPS, WORK_URGENT_COLOR, workStatusColor } from "./workGlyphs";
import { attachmentRefs, dropPendingImages, rewriteAttachmentRefs } from "./workMarkdown";
import { formatRelativeTime } from "../../utils/relativeTime";
import type { WorkAttachment, WorkItem, WorkItemEvent, WorkItemPatch, WorkLabel, WorkPerson, WorkStatus, WorkTeam } from "../../types/workBoard";

/**
 * Work item detail (itemKey set) or a new item (creating), one column like Linear (CORE-192,
 * docs/stories/work-board-task-form-attachments.md): an inline title, a chip row for the
 * properties, the description (the `problem` field), and Change / Done when as sections added
 * on demand. Screenshots go in by paste, drop or the picker (camera on phones); on a new item
 * they wait and upload right after Create. The history is the API's append-only event trail.
 *
 * Open/close (CORE-195): the board passes the row it already has (`initialItem`), so the form
 * shows at once and only the history waits under a skeleton. Closing changes nothing on screen;
 * the form resets after the dialog has faded out (`after-leave`).
 */
const props = withDefaults(
  defineProps<{
    itemKey: string | null;
    creating: boolean;
    teams: readonly WorkTeam[];
    defaultTeam: string | null;
    /** The board row for `itemKey`, shown until the full item arrives. */
    initialItem?: WorkItem | null;
    /** The label catalog, for the picker's choices and colours (CORE-219). */
    labels?: readonly WorkLabel[];
    /** The server takes no writes (CORE-586). */
    readOnly?: boolean;
  }>(),
  { initialItem: null, labels: () => [], readOnly: false },
);
const emit = defineEmits<{ close: []; saved: [item: WorkItem] }>();
const { t, locale } = useI18n();

const TITLE_MAX = 200;
const NOTE_MAX = 3000;
const DRAFT_TITLE_MAX = 80;
const BODY_MAX = 5000;
const BODY_FIELDS = ["problem", "change", "done_when"] as const;
const SECTION_FIELDS = ["change", "done_when"] as const;
type SectionField = (typeof SECTION_FIELDS)[number];

const open = computed(() => props.creating || props.itemKey !== null);
/** What the dialog is showing; kept through the leave so nothing redraws while it fades. */
const session = reactive<{ key: string | null; creating: boolean }>({ key: null, creating: false });
const loadFailure = ref<unknown>(null);
const seed = ref<WorkItem | null>(null);
const problemEditor = ref<InstanceType<typeof WorkMarkdownEditor> | null>(null);
const loaded = ref<WorkItemDetail | null>(null);
/** The item as far as it is known: the full fetch, else the board row. */
const current = computed(() => loaded.value?.item ?? seed.value);
const saving = ref(false);
const { show } = useNotifications();
/** The last write that did not happen, worded for the screen (CORE-586). */
const saveFailure = ref("");
const note = ref("");
const voice = useVoiceInput();
watch(
  () => props.creating,
  (creating) => {
    if (creating) void voice.loadStatus();
  },
  { immediate: true },
);
onBeforeUnmount(() => voice.reset());

/** CORE-673: one big mic. Tap to record, tap again to stop; the transcript lands in the note, then the AI drafts it. */
async function toggleMic(): Promise<void> {
  if (voice.state.value === "listening") {
    const text = await voice.stop();
    if (text) {
      note.value = note.value.trim() ? `${note.value.trim()} ${text}` : text;
      await draftFromNote();
    }
    return;
  }
  await voice.start();
}
const micCaption = computed(() => {
  const st = voice.state.value;
  if (st === "listening") return t("workBoard.draft.mic.listening");
  if (st === "working") return t("workBoard.draft.mic.working");
  if (st === "denied" || st === "error") return t(`workBoard.draft.mic.${st}`);
  return t("workBoard.draft.mic.start");
});
const drafting = ref(false);
const draftFailure = ref("");
/** CORE-595: the New item text is kept on the phone while it is typed; true when it came back from there. */
const draftRestored = ref(false);
/** The queued screenshot being drawn on (CORE-595, P6). */
const markup = ref<PendingAttachment | null>(null);
function onMarked(file: File): void {
  if (markup.value) itemQueue.replace(markup.value.id, file);
  markup.value = null;
}
const appInfo = inject(APP_VERSION_KEY, undefined);
let draftTimer: ReturnType<typeof setTimeout> | undefined;


function reasonOf(err: unknown): string {
  return workFailureReason(err, (key, params) => t(key, params ?? {}));
}

function reportSaveFailure(what: "create" | "save" | "comment" | "upload" | "remove" | "verify", err: unknown): void {
  saveFailure.value = t(`workBoard.saveError.${what}`, { reason: reasonOf(err) });
}
const comment = ref("");
const commenting = ref(false);
const people = ref<WorkPerson[]>([]);
const shown = reactive<Record<SectionField, boolean>>({ change: false, done_when: false });
/** Done when as checkboxes (CORE-195); the text box only while editing it, or while it has no task line yet. */
const editingChecklist = ref(false);
const checklistBefore = ref("");
const checklist = computed(() => checklistLines(form.done_when));
const showChecklist = computed(() => !editingChecklist.value && checklist.value.length > 0);

/** Leaving the text box turns what was typed into tasks; untouched text (e.g. old prose) stays as it was. */
function finishChecklist(): void {
  if (form.done_when !== checklistBefore.value) form.done_when = asChecklist(form.done_when);
  editingChecklist.value = false;
}

const itemQueue = usePendingAttachments();
const commentQueue = usePendingAttachments();
const uploading = reactive(new Set<number>());
const urls = reactive<Record<string, string>>({});
const dragging = ref(false);
const itemPicker = ref<HTMLInputElement | null>(null);
const commentPicker = ref<HTMLInputElement | null>(null);

interface Form {
  team: string;
  title: string;
  problem: string;
  change: string;
  done_when: string;
  status: WorkStatus;
  priority: number;
  assignee: string | null;
  /** YYYY-MM-DD, or "" for none (what a date input gives). */
  due_date: string;
  /** Without the technical `session` label, which nobody edits here. Hold is one of them (CORE-221). */
  labels: string[];
}
const form = reactive<Form>(blankForm());

function discardDraft(): void {
  clearTimeout(draftTimer);
  clearWorkDraft();
  draftRestored.value = false;
  note.value = "";
  Object.assign(form, { title: "", problem: "", change: "", done_when: "" });
}

watch(
  () => [session.creating, form.team, note.value, form.title, form.problem, form.change, form.done_when] as const,
  ([creating, team, noteText, title, problem, change, done_when]) => {
    clearTimeout(draftTimer);
    if (!creating) return;
    draftTimer = setTimeout(() => saveWorkDraft({ team, note: noteText, title, problem, change, done_when }), 400);
  },
);
onBeforeUnmount(() => clearTimeout(draftTimer));

function blankForm(): Form {
  return {
    team: props.defaultTeam ?? props.teams[0]?.key ?? "",
    title: "",
    problem: "",
    change: "",
    done_when: "",
    status: "backlog",
    priority: 0,
    assignee: null,
    due_date: "",
    labels: [],
  };
}

function formFrom(item: WorkItem): Form {
  return {
    team: item.team_key,
    title: item.title,
    problem: item.problem ?? "",
    change: item.change ?? "",
    done_when: item.done_when ?? "",
    status: item.status,
    priority: item.priority,
    assignee: item.assignee,
    due_date: item.due_date ?? "",
    labels: shownLabels(item),
  };
}

interface ListChip {
  name: string;
  icon: string;
  label: string;
  value: string | number | null;
  /** The value's colour, when the chip is tinted by it (CORE-225). */
  tone?: string;
  /** `group` opens a menu section above the option; `status` / `priority` draw its mark. */
  options: { value: string | number | null; title: string; group?: string; status?: WorkStatus; priority?: number }[];
  select: (value: string | number | null) => void;
}

function personLabel(email: string): string {
  return people.value.find((p) => p.email === email)?.name || email;
}

const listChips = computed<ListChip[]>(() => {
  const chips: ListChip[] = [];
  if (session.creating) {
    chips.push({
      name: "team",
      icon: "mdi-account-group-outline",
      label: form.team || t("workBoard.field.team"),
      value: form.team,
      options: props.teams.map((team) => ({ value: team.key, title: `${team.key} · ${team.name}` })),
      select: (v) => (form.team = String(v)),
    });
  }
  chips.push(
    {
      name: "status",
      icon: "mdi-circle-half-full",
      label: t(`workBoard.status.${form.status}`),
      value: form.status,
      tone: workStatusColor(form.status),
      options: WORK_STATUS_GROUPS.flatMap((group) =>
        group.statuses.map((value, index) => ({
          value,
          title: t(`workBoard.status.${value}`),
          status: value,
          group: index === 0 ? t(`workBoard.statusGroup.${group.id}`) : undefined,
        })),
      ),
      select: (v) => (form.status = v as WorkStatus),
    },
    {
      name: "priority",
      icon: "mdi-signal-cellular-2",
      label: t(`workBoard.priority.p${form.priority}`),
      value: form.priority,
      tone: form.priority === 1 ? WORK_URGENT_COLOR : undefined,
      options: WORK_PRIORITIES.map((value) => ({ value, title: t(`workBoard.priority.p${value}`), priority: value })),
      select: (v) => (form.priority = Number(v)),
    },
    {
      name: "assignee",
      icon: "mdi-account-circle-outline",
      label: form.assignee ? personLabel(form.assignee) : t("workBoard.dialog.unassigned"),
      value: form.assignee,
      options: [{ value: null, title: t("workBoard.dialog.unassigned") }, ...people.value.map((p) => ({ value: p.email, title: p.name || p.email }))],
      select: (v) => (form.assignee = v === null ? null : String(v)),
    },
  );
  return chips;
});

const hiddenSections = computed(() => SECTION_FIELDS.filter((name) => !shown[name]));
/** Where the code is, as CI last reported it (CORE-221). */
const git = computed(() => (current.value ? gitMarker(current.value) : null));
/** The post-landing test result (CORE-277). */
const verify = computed(() => (current.value ? verifyMarker(current.value) : null));
const acMap = computed(() => current.value?.ac_map ?? []);
const missingTests = computed(() => current.value?.missing_tests ?? []);

/** The handover's before/after (CORE-300): one row per line, the list dash dropped. */
const beforeAfterRows = computed(() =>
  (current.value?.before_after ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*-\s*/, "").trim())
    .filter(Boolean)
);
const rerunning = ref(false);
/** Queues the checks again; the board returns the ticket to Verifying. */
async function rerun(): Promise<void> {
  if (!current.value || rerunning.value) return;
  rerunning.value = true;
  try {
    const item = await rerunWorkVerify(current.value.key);
    if (loaded.value) loaded.value.item = item;
    else seed.value = item;
    showItem(item);
    emit("saved", item);
  } catch (err) {
    reportSaveFailure("verify", err);
  } finally {
    rerunning.value = false;
  }
}
/** Hold only means something while the ticket is open. */
const canHold = computed(() => !session.creating && !!current.value && form.status !== "done" && form.status !== "canceled");
/** Hold is the label `hold`, so the button and the label picker edit the same list. */
const held = computed(() => form.labels.includes(HOLD_LABEL));
function toggleHold(): void {
  form.labels = held.value ? form.labels.filter((label) => label !== HOLD_LABEL) : [...form.labels, HOLD_LABEL];
}
const developmentCount = computed(() => (current.value ? current.value.links.length + (current.value.branch ? 1 : 0) : 0));
/** What the description shows inline stays out of the attachment strip (CORE-195). */
const inlineRefs = computed(() => attachmentRefs(form.problem));
const itemAttachments = computed(() => loaded.value?.attachments.filter((a) => a.event_id === null && !inlineRefs.value.has(a.id)) ?? []);
const stripQueue = computed(() => itemQueue.pending.value.filter((entry) => !inlineRefs.value.has(pendingRef(entry))));
const inlineImages = computed<Record<string, string>>(() => {
  const images: Record<string, string> = { ...urls };
  for (const entry of itemQueue.pending.value) if (entry.preview) images[pendingRef(entry)] = entry.preview;
  return images;
});

function pendingRef(entry: PendingAttachment): string {
  return `pending-${entry.id}`;
}

function attachmentsOf(eventId: string): WorkAttachment[] {
  return loaded.value?.attachments.filter((a) => a.event_id !== null && String(a.event_id) === String(eventId)) ?? [];
}

const rejectionText = computed(() => {
  const reason = itemQueue.rejected.value ?? commentQueue.rejected.value;
  return reason ? t(reason === "type" ? "workBoard.dialog.rejectedType" : "workBoard.dialog.rejectedSize") : "";
});

const patch = computed<WorkItemPatch>(() => {
  if (!current.value) return {};
  const before = formFrom(current.value);
  const out: WorkItemPatch = {};
  if (form.title.trim() !== before.title) out.title = form.title.trim();
  for (const name of BODY_FIELDS) if (form[name].trim() !== before[name]) out[name] = form[name].trim() || null;
  if (form.status !== before.status) out.status = form.status;
  if (form.priority !== before.priority) out.priority = form.priority;
  if (form.assignee !== before.assignee) out.assignee = form.assignee;
  if (form.due_date !== before.due_date) out.due_date = form.due_date || null;
  if (!sameValue(form.labels, before.labels)) {
    const hidden = current.value.labels.filter((label) => !before.labels.includes(label));
    out.labels = [...hidden, ...form.labels];
  }
  return out;
});

/** Why the ticket may not enter Approved yet (CORE-234); the API refuses the same save. */
const approvedText = computed(() => {
  const from = session.creating ? "backlog" : current.value?.status;
  const missing = from ? approvedBlocker({ status: from, priority: form.priority, done_when: form.done_when }, form.status) : null;
  return missing ? t(`workBoard.approved.${missing}`) : "";
});

const canSave = computed(() => {
  if (props.readOnly || !form.title.trim() || approvedText.value) return false;
  return session.creating ? !!form.team : Object.keys(patch.value).length > 0;
});
const canComment = computed(() => !props.readOnly && (!!comment.value.trim() || commentQueue.pending.value.length > 0));

function formatDueDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString(locale.value === "mx" ? "es-MX" : locale.value, { day: "numeric", month: "short" });
}

function showItem(item: WorkItem): void {
  Object.assign(form, formFrom(item));
  for (const name of SECTION_FIELDS) shown[name] = !!form[name];
}

function sameValue(a: Form[keyof Form], b: Form[keyof Form]): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, index) => value === b[index]);
  return a === b;
}

/** True while the form still says what the known item says, i.e. nothing was typed yet. */
function untouched(): boolean {
  const base = current.value ? formFrom(current.value) : blankForm();
  return (Object.keys(base) as (keyof Form)[]).every((name) => sameValue(form[name], base[name]));
}

async function load(): Promise<void> {
  const key = session.key;
  if (!key) return;
  loadFailure.value = null;
  try {
    const detail = await fetchWorkItem(key);
    if (session.key !== key) return;
    const keepEdits = !untouched();
    loaded.value = detail;
    if (!keepEdits) showItem(detail.item);
    void signImages(detail.item.key, detail.attachments);
  } catch (err) {
    if (session.key === key) loadFailure.value = err;
  }
}

async function loadPeople(): Promise<void> {
  try {
    people.value = await fetchWorkPeople();
  } catch {
    // benign: useWorkBoard already reported it; the assignee menu offers only "Unassigned"
  }
}

/** Thumbnails need a signed URL each; a failure leaves the icon. */
async function signImages(key: string, files: readonly WorkAttachment[]): Promise<void> {
  await Promise.all(
    files
      .filter((file) => isImage(file.mime_type) && !urls[file.id])
      .map(async (file) => {
        try {
          urls[file.id] = await fetchAttachmentUrl(key, file.id);
        } catch {
          // benign: reported by useWorkBoard; the tile shows an icon instead
        }
      }),
  );
}

/** CORE-588: the note becomes a draft; when the AI is out, the raw note still lands in Problem and the admin is told why. */
let draftRun = 0;
async function draftFromNote(): Promise<void> {
  const text = note.value.trim();
  if (!text || drafting.value) return;
  const run = ++draftRun;
  drafting.value = true;
  draftFailure.value = "";
  try {
    const draft = await draftWorkItem(text);
    if (run !== draftRun) return; // the dialog was reset while the AI was working
    // Only blank fields are filled: whatever was typed or pasted before stays.
    if (!form.title.trim()) form.title = draft.title.slice(0, TITLE_MAX);
    if (!form.problem.trim()) form.problem = draft.problem;
    if (!form.change.trim()) form.change = draft.change;
    if (!form.done_when.trim()) form.done_when = draft.done_when;
    for (const name of SECTION_FIELDS) shown[name] = !!form[name];
    note.value = "";
  } catch (err) {
    if (run !== draftRun) return;
    draftFailure.value = t("workBoard.draft.failed", { reason: reasonOf(err) });
    if (!form.title.trim())
      form.title = (text.split("\n")[0] ?? text).slice(0, DRAFT_TITLE_MAX);
    form.problem = form.problem.trim() ? `${form.problem}\n\n${text}` : text;
    note.value = "";
  } finally {
    if (run === draftRun) drafting.value = false;
  }
}

function reset(): void {
  draftRun++;
  drafting.value = false;
  seed.value = null;
  loaded.value = null;
  loadFailure.value = null;
  saveFailure.value = "";
  note.value = "";
  draftFailure.value = "";
  draftRestored.value = false;
  comment.value = "";
  Object.assign(form, blankForm());
  shown.change = false;
  shown.done_when = false;
  editingChecklist.value = false;
  itemQueue.clear();
  commentQueue.clear();
}

// Opening (or switching to another item) starts fresh; closing touches nothing until after-leave.
watch(
  () => [props.itemKey, props.creating] as const,
  ([key, creating]) => {
    if (!key && !creating) return;
    reset();
    session.key = creating ? null : key;
    session.creating = creating;
    if (creating) {
      const saved = loadWorkDraft();
      if (saved) {
        note.value = saved.note;
        Object.assign(form, { title: saved.title, problem: saved.problem, change: saved.change, done_when: saved.done_when });
        shown.change = !!saved.change;
        shown.done_when = !!saved.done_when;
        draftRestored.value = true;
      }
    }
    if (!creating && props.initialItem?.key === key) {
      seed.value = props.initialItem;
      showItem(props.initialItem);
    }
    if (!people.value.length) void loadPeople();
    void load();
  },
  { immediate: true },
);

function onAfterLeave(): void {
  if (open.value) return;
  reset();
  session.key = null;
  session.creating = false;
}

function route(files: File[], target: "item" | "comment"): void {
  if (!files.length) return;
  if (target === "comment") {
    commentQueue.add(files);
    return;
  }
  const added = itemQueue.add(files);
  if (loaded.value) void uploadNow(loaded.value.item.key, added);
}

/** Files pasted or dropped into the description: images go inline at the caret, the rest to the strip. */
function onEditorFiles(files: File[]): void {
  const added = itemQueue.add(files);
  problemEditor.value?.insertImages(added.filter((entry) => entry.preview).map((entry) => ({ ref: pendingRef(entry), alt: entry.file.name })));
  if (loaded.value) void uploadNow(loaded.value.item.key, added);
}

/**
 * Uploads queued item files one by one; each leaves the queue once it is stored. Returns the
 * `pending-<n>` → attachment id map, so a new item's description can be re-pointed after Create,
 * and the first failure.
 */
async function uploadQueued(key: string, entries: readonly PendingAttachment[]): Promise<{ ids: Record<string, string>; failure: unknown }> {
  const ids: Record<string, string> = {};
  let failure: unknown = null;
  for (const entry of entries) {
    uploading.add(entry.id);
    try {
      const attachment = await uploadWorkAttachment(key, entry.file);
      ids[pendingRef(entry)] = attachment.id;
      if (loaded.value?.item.key === key) {
        loaded.value.attachments.push(attachment);
        form.problem = rewriteAttachmentRefs(form.problem, { [pendingRef(entry)]: attachment.id });
        void signImages(key, [attachment]);
      }
      itemQueue.remove(entry.id);
    } catch (err) {
      failure ??= err; // the file stays in the queue to remove or retry
    } finally {
      uploading.delete(entry.id);
    }
  }
  return { ids, failure };
}

/** Files added to a ticket that already exists upload at once (CORE-586: a failure is said). */
async function uploadNow(key: string, entries: readonly PendingAttachment[]): Promise<void> {
  const { failure } = await uploadQueued(key, entries);
  if (failure) reportSaveFailure("upload", failure);
}

// The description editor handles its own paste and drop (and prevents the default).
function onPaste(event: ClipboardEvent): void {
  if (event.defaultPrevented) return;
  const files = filesFromTransfer(event.clipboardData);
  if (!files.length) return;
  event.preventDefault();
  const inComment = event.target instanceof Element && event.target.closest("[data-comment-box]") !== null;
  route(files, inComment ? "comment" : "item");
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  if (event.defaultPrevented) return;
  event.preventDefault();
  const inComment = event.target instanceof Element && event.target.closest("[data-comment-box]") !== null;
  route(filesFromTransfer(event.dataTransfer), inComment ? "comment" : "item");
}

function onDragLeave(event: DragEvent): void {
  if (!(event.currentTarget instanceof Element) || !(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
    dragging.value = false;
  }
}

function onPick(event: Event, target: "item" | "comment"): void {
  const input = event.target as HTMLInputElement;
  route(Array.from(input.files ?? []), target);
  input.value = "";
}

/** The image shown full screen (CORE-202); null when the preview is closed. */
const preview = ref<{ url: string; alt: string } | null>(null);

function previewInline(imageRef: string): void {
  const url = inlineImages.value[imageRef];
  if (url) preview.value = { url, alt: loaded.value?.attachments.find((a) => a.id === imageRef)?.filename ?? "" };
}

async function openAttachment(file: WorkAttachment): Promise<void> {
  if (!loaded.value) return;
  if (isImage(file.mime_type)) {
    try {
      preview.value = { url: urls[file.id] ?? (await fetchAttachmentUrl(loaded.value.item.key, file.id)), alt: file.filename };
    } catch {
      // benign: the URL could not be signed; the thumbnail stays and a second click asks again.
    }
    return;
  }
  // A PDF opens in a tab, before the await so Safari keeps it as a user gesture, then pointed at the fresh URL. the await so Safari keeps it as a user gesture, then pointed at the fresh URL.
  // ("noopener" would make window.open return null, so the opener is cut by hand.)
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  try {
    const url = await fetchAttachmentUrl(loaded.value.item.key, file.id);
    if (tab) tab.location.href = url;
  } catch {
    tab?.close();
  }
}

async function removeAttachment(file: WorkAttachment): Promise<void> {
  if (!loaded.value) return;
  try {
    await deleteWorkAttachment(loaded.value.item.key, file.id);
    loaded.value.attachments = loaded.value.attachments.filter((a) => a.id !== file.id);
  } catch (err) {
    reportSaveFailure("remove", err); // the tile stays
  }
}

/**
 * The ticket exists from here on, so nothing below may leave the form asking to create it again
 * (CORE-586): the files and the description's image links are saved on a best-effort basis and a
 * failure is said together with the key.
 */
async function finishCreate(item: WorkItem, problemText: string): Promise<void> {
  clearTimeout(draftTimer);
  clearWorkDraft();
  const { ids, failure: uploadFailure } = await uploadQueued(item.key, [...itemQueue.pending.value]);
  let failure = uploadFailure;
  let saved = item;
  const problem = dropPendingImages(rewriteAttachmentRefs(problemText, ids)).trim() || null;
  if (problem !== item.problem) {
    try {
      saved = await patchWorkItem(item.key, { problem });
    } catch (err) {
      failure ??= err;
    }
  }
  haptic(failure ? "error" : "success");
  if (failure) show(t("workBoard.createdPartial", { key: item.key, reason: reasonOf(failure) }), "warning");
  else show(t("workBoard.created", { key: item.key }), "success");
  emit("saved", saved);
}

async function save(): Promise<void> {
  saving.value = true;
  saveFailure.value = "";
  const creating = session.creating;
  try {
    if (creating) {
      // CORE-595: where and on what the ticket was filed, so it can be reproduced.
      const problemText = form.problem.trim() ? withCaptureContext(form.problem, currentCaptureContext(appInfo ? formatAppNumber(appInfo) : "unknown")) : form.problem;
      await finishCreate(
        await createWorkItem({
          team: form.team,
          title: form.title.trim(),
          problem: problemText.trim() || null,
          change: form.change.trim() || null,
          done_when: form.done_when.trim() || null,
          status: form.status,
          priority: form.priority,
          assignee: form.assignee,
          due_date: form.due_date || null,
          ...(form.labels.length ? { labels: form.labels } : {}),
        }),
        problemText,
      );
      return;
    }
    if (!current.value) return;
    const item = await patchWorkItem(current.value.key, patch.value);
    if (loaded.value) loaded.value.item = item;
    else seed.value = item;
    showItem(item);
    emit("saved", item);
    await load();
  } catch (err) {
    reportSaveFailure(creating ? "create" : "save", err); // the form stays open with the edits
  } finally {
    saving.value = false;
  }
}

async function sendComment(): Promise<void> {
  if (!loaded.value || !canComment.value) return;
  const key = loaded.value.item.key;
  commenting.value = true;
  saveFailure.value = "";
  let sent = false;
  try {
    // Files without text belong to the item itself.
    const event = comment.value.trim() ? await addWorkItemComment(key, comment.value.trim()) : null;
    if (event) loaded.value.events.push(event);
    sent = true;
    comment.value = "";
    for (const entry of [...commentQueue.pending.value]) {
      const attachment = await uploadWorkAttachment(key, entry.file, event ? String(event.id) : null);
      loaded.value.attachments.push(attachment);
      commentQueue.remove(entry.id);
    }
    void signImages(key, loaded.value.attachments);
  } catch (err) {
    reportSaveFailure(sent ? "upload" : "comment", err); // what was not sent stays in the composer
  } finally {
    commenting.value = false;
  }
}

function actorLabel(event: WorkItemEvent): string {
  if (event.actor_kind === "agent") return t("workBoard.actor.agent");
  if (event.actor_kind === "import") return t("workBoard.actor.import");
  if (event.actor_kind === "session") return t("workBoard.actor.session", { name: (event.actor ?? "").replace(/^session:/, "") });
  return event.actor ?? "";
}

function eventText(event: WorkItemEvent): string {
  // Created and status events are drawn in the template, with their status glyphs.
  return event.kind === "edit" ? t("workBoard.event.edit", { fields: event.body ?? "" }) : (event.body ?? "");
}
</script>

<style scoped>
.work-dialog {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-radius: 12px;
  outline: 2px dashed transparent;
  outline-offset: 4px;
  transition: outline-color 0.15s ease;
}

.work-dialog__note {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  margin-bottom: 16px;
  padding: 16px;
  border-radius: var(--pwa-radius);
}

.work-dialog__mic {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 8px 0 0;
}

.work-dialog__mic-btn {
  display: grid;
  place-items: center;
  width: 88px;
  height: 88px;
  border: 0;
  border-radius: 50%;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  box-shadow: 0 8px 24px rgba(var(--v-theme-primary), 0.35);
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;
}

.work-dialog__mic-btn:active {
  transform: scale(0.94);
}

.work-dialog__mic-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.work-dialog__mic-btn--on {
  animation: work-mic-pulse 1.4s ease-out infinite;
}

@keyframes work-mic-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(var(--v-theme-primary), 0.45);
  }
  100% {
    box-shadow: 0 0 0 28px rgba(var(--v-theme-primary), 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .work-dialog__mic-btn--on {
    animation: none;
  }
}

.work-dialog__mic-caption {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 500;
  text-align: center;
}

.work-dialog__mic-caption--error {
  color: rgb(var(--v-theme-error-ink));
}

.work-dialog__mic-or {
  margin: 4px 0 0;
  font-size: 0.8125rem;
  opacity: 0.6;
}

.work-dialog__note > .v-btn {
  align-self: center;
}

.work-dialog__feedback {
  display: flex;
  flex-direction: column;
  flex: none;
  gap: 8px;
  padding: 0 24px 8px;
}

.work-dialog--dragging {
  outline-color: rgb(var(--v-theme-primary));
}

.work-dialog__title :deep(textarea) {
  font-size: 1.375rem;
  font-weight: 600;
  line-height: 1.3;
  padding-top: 0;
  /* Vuetify fades a textarea's top edge for scrolled text; with no top padding that fade hid the title. */
  mask-image: none;
}

.work-dialog__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* A chip takes the colour of its value (CORE-225); the glyph's shape still carries the meaning. */
.work-dialog__chip--tinted {
  background: color-mix(in srgb, var(--chip-tone) 16%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--chip-tone) 36%, transparent);
}

.work-dialog__chip--tinted :deep(.v-chip__underlay) {
  opacity: 0;
}

.work-dialog__chip-mark {
  margin-inline-end: 4px;
}

.work-dialog__menu-mark {
  margin-inline-end: 12px;
}

.work-dialog__due-menu {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  padding: 12px;
  min-width: 220px;
}

.work-dialog__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.work-dialog__label {
  font-size: 0.75rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.work-dialog__tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.work-dialog__checklist {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0;
}

/* Visually hidden, not display:none: some browsers ignore .click() on an undisplayed file input. */
.work-dialog__picker {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
}

.work-dialog__files {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.work-dialog__file {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 96px;
}

.work-dialog__file--pending .work-dialog__thumb {
  opacity: 0.72;
}

.work-dialog__thumb {
  position: relative;
  display: grid;
  place-items: center;
  width: 96px;
  height: 72px;
  overflow: hidden;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  cursor: pointer;
}

.work-dialog__thumb img {
  width: 100%;
  height: 100%;
  /* The whole screenshot, not its cropped middle (CORE-202). */
  object-fit: contain;
}

/* No actions row under it, so the body needs its own bottom breathing room (as AddonCard's lightbox). */
.work-dialog__preview {
  display: grid;
  place-items: center;
  padding-bottom: 16px;
}

.work-dialog__preview img {
  display: block;
  max-width: 100%;
  max-height: 80vh;
  object-fit: contain;
  border-radius: 8px;
  cursor: zoom-out;
}

.work-dialog__thumb--small {
  width: 48px;
  height: 36px;
  border-radius: 4px;
}

.work-dialog__thumb-spinner {
  position: absolute;
}

.work-dialog__file-name {
  overflow: hidden;
  font-size: 0.75rem;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.work-dialog__file-remove {
  position: absolute;
  top: -8px;
  right: -8px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 0 0 1px rgba(var(--v-border-color), var(--v-border-opacity));
}

.work-dialog__file-draw {
  top: 48px;
  color: rgb(var(--v-theme-on-primary));
  background: rgb(var(--v-theme-primary));
}

.work-dialog__verify-rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.work-dialog__verify-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.875rem;
}

.work-dialog__verify-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  font-size: 0.875rem;
}

.work-dialog__hint,
.work-dialog__rejected {
  margin: 0;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.work-dialog__rejected {
  color: rgb(var(--v-theme-error-ink));
}

.work-dialog__branch {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8125rem;
}

.work-dialog__events {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.work-dialog__event {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.work-dialog__event-meta {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.work-dialog__event-text {
  font-size: 0.875rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.work-dialog__event-move {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 0.875rem;
}

.work-dialog__event-status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.work-dialog__event-files {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.work-dialog__comment {
  display: flex;
  align-items: flex-end;
  gap: 4px;
}
</style>
