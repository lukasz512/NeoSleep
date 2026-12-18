<template>
  <VDialog
    :model-value="modelValue"
    :max-width="maxWidth"
    :persistent="persistent || dirty"
    scrollable
    :class="[
      'pwa-form-dialog',
      {
        'pwa-form-dialog--sheet': asSheet,
        'pwa-form-dialog--fill': asSheet && fill,
      },
    ]"
    content-class="pwa-form-dialog__content"
    :transition="asSheet ? sheetDialogTransition : originDialogTransition"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
    @after-leave="emit('after-leave')"
  >
    <VCard
      ref="cardRef"
      v-sheet-drag="persistent || !closable ? null : onSwipeDown"
      class="pwa-form-dialog__card"
      :class="{ 'pwa-form-dialog__card--folder': asFolder }"
      data-testid="app-form-dialog"
    >
      <!-- NEO-92 "Carpeta": the folder's spine (record identity + section
           index), a left column beside header/body/actions. Not on phones. -->
      <aside
        v-if="asFolder"
        class="pwa-form-dialog__spine"
        data-testid="app-form-dialog-spine"
      >
        <slot name="spine" />
      </aside>
      <AppDialogHeader
        v-if="title"
        :title="title"
        :avatar-entity-type="asFolder ? undefined : avatarEntityType"
        :avatar-name="avatarName"
        :avatar-first-name="avatarFirstName"
        :avatar-last-name="avatarLastName"
        :closable="closable"
        @close="onHeaderClose"
      />
      <slot name="header-extra" />
      <VCardText
        ref="bodyRef"
        class="pwa-form-dialog__body"
        :class="{
          'pwa-form-dialog__body--scrolled': scrolled,
          'pwa-form-dialog__body--more': hasMore,
          'pwa-form-dialog__body--end': !$slots.actions,
        }"
        data-testid="app-form-dialog-body"
        @scroll.passive="measure"
      >
        <div ref="innerRef" class="pwa-form-dialog__body-inner">
          <slot />
        </div>
      </VCardText>
      <VCardActions v-if="$slots.actions" class="pwa-form-dialog__actions">
        <slot name="actions" />
      </VCardActions>
    </VCard>
    <!-- Nested dialogs (e.g. an AppConfirmDialog for discard-changes); they
         teleport to the overlay container, this only keeps them scoped. -->
    <slot name="overlays" />
    <AppConfirmDialog
      v-model="discardOpen"
      :text="t('app.common.discardChanges')"
      :secondary-label="t('app.common.cancel')"
      :secondary-color="null"
      :primary-label="t('app.common.discard')"
      primary-color="error"
      primary-variant="text"
      max-width="360"
      @secondary="discardOpen = false"
      @primary="confirmDiscard"
    />
  </VDialog>
</template>

<script setup lang="ts">
/**
 * The one shell for every form-style dialog in the PWA (entity create/edit via
 * FormRenderer, EventForm, the OrthoApnea wizard and transaction log, the
 * clinical questionnaire/upload/QR dialogs, ...). Header and actions stay
 * pinned; only the body between them scrolls, so a form taller than the
 * screen is always reachable and its Save button always visible.
 *
 * Why a component and not per-dialog markup: "the form doesn't scroll" came
 * back more than once, each time because one hand-built dialog missed a piece
 * (no `scrollable`, an `overflow: hidden` on the card, a local max-height
 * hack). On Vuetify 4 every Vuetify rule lives in a cascade layer, so any
 * unlayered app CSS on the card silently beats Vuetify's own
 * `overflow-y: auto` — which is exactly how all form dialogs lost scrolling
 * after the Vuetify 4 upgrade. The scroll model is now owned here plus the
 * `.pwa-form-dialog*` rules in styles/theme.scss, and nowhere else.
 * Guarded by AppFormDialog.spec.ts (no raw VDialog outside the shells) and
 * e2e/dialog-scroll.spec.ts (real-browser scrolling, all engines).
 *
 * Lifecycle rule (CORE-195): a caller keeps its content unchanged until
 * `after-leave` and resets there (or on the next open), and opens with the
 * data it already has instead of a loader. e2e/dialog-leave.spec.ts guards it.
 *
 * On phone widths it is a bottom sheet (sheetDialogTransition, theme.scss
 * `.pwa-form-dialog--sheet`); elsewhere it grows from the tapped element.
 *
 * The body also exposes whether it is scrolled / has more below, which draws
 * M3's hairline dividers under the header and above the actions only while
 * content actually runs behind them.
 */
import {
  computed,
  getCurrentInstance,
  onBeforeUnmount,
  ref,
  useSlots,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";
import { VCardText } from "vuetify/components";
import { originDialogTransition, sheetDialogTransition, vSheetDrag } from "@ui";
import AppConfirmDialog from "./AppConfirmDialog.vue";
import AppDialogHeader from "./AppDialogHeader.vue";
import type { AppAvatarEntityType } from "./AppAvatar.vue";

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    /** Omit only for dialogs that draw their own header (none today). */
    title?: string;
    avatarEntityType?: AppAvatarEntityType;
    avatarName?: string;
    avatarFirstName?: string;
    avatarLastName?: string;
    closable?: boolean;
    persistent?: boolean;
    /**
     * Unsaved input. While true, an overlay click or Esc cannot close the dialog, and
     * the X (when the caller has no `close` handler of its own) asks to discard first.
     */
    dirty?: boolean;
    maxWidth?: number | string;
    /**
     * The folder layout (NEO-92) when a `spine` slot is given: a left spine
     * column beside the page. Desktop only (≥ 960px): on tablets (a tile)
     * and phones (a bottom sheet) the caller puts a compact index in
     * `header-extra` instead.
     */
    folder?: boolean;
    /**
     * The caller's `close` handler already asks before unsaved input is lost, so a
     * swipe-down (CORE-593) goes straight to it instead of asking here too.
     */
    confirmsClose?: boolean;
    /** On phones, the whole screen instead of a bottom sheet (CORE-192 work items). */
    fill?: boolean;
  }>(),
  {
    title: undefined,
    avatarEntityType: undefined,
    avatarName: "",
    avatarFirstName: "",
    avatarLastName: "",
    closable: true,
    persistent: false,
    dirty: false,
    maxWidth: 680,
    folder: false,
    fill: false,
    confirmsClose: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  /** The header's X — callers decide (e.g. ask to discard unsaved changes). */
  close: [];
  /** The body scrolled or resized — the folder's section index follows it. */
  "body-scroll": [el: HTMLElement];
  /**
   * The leave transition has finished and the dialog is gone (CORE-195).
   * Reset form state here, never on close: a reset on close redraws the
   * content in front of the user while it fades out.
   */
  "after-leave": [];
}>();

const { t } = useI18n();
const discardOpen = ref(false);
// A caller that listens to `close` owns the X (e.g. its own discard flow). Every other caller
// gets the default: the X closes the dialog, after a discard confirm when `dirty`. Before this,
// a dialog without an `@close` had an X that did nothing (NEO-261).
const callerHandlesClose = !!getCurrentInstance()?.vnode.props?.onClose;

function onHeaderClose() {
  if (callerHandlesClose) emit("close");
  else if (props.dirty) discardOpen.value = true;
  else emit("update:modelValue", false);
}

function confirmDiscard() {
  discardOpen.value = false;
  if (callerHandlesClose) emit("close");
  else emit("update:modelValue", false);
}

// Phone sheets close by swiping down (CORE-593). Same path as the X, except that typed
// input is asked about first unless the caller already does that itself.
function onSwipeDown(touched: boolean) {
  if (!props.confirmsClose && (touched || props.dirty)) discardOpen.value = true;
  else onHeaderClose();
}

// Phones (< 600px, Vuetify xs): an M3 bottom sheet sliding up from the screen
// edge, within thumb reach, instead of a centred card (NEO-85).
const { xs: asSheet, mdAndUp } = useDisplay();
const slots = useSlots();
// The spine needs room beside the page: desktop only (≥ 960px). Tablets keep
// the single tile and phones the bottom sheet; both show the index as chips.
const asFolder = computed(() => props.folder && mdAndUp.value && !!slots.spine);

const bodyRef = ref<InstanceType<typeof VCardText> | null>(null);
const innerRef = ref<HTMLElement | null>(null);
const scrolled = ref(false);
const hasMore = ref(false);

function bodyEl(): HTMLElement | null {
  const el: unknown = bodyRef.value?.$el;
  return el instanceof HTMLElement ? el : null;
}

function measure() {
  const el = bodyEl();
  if (!el) return;
  scrolled.value = el.scrollTop > 0;
  hasMore.value = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  emit("body-scroll", el);
}

// The body's own box is fixed by the flex layout; what changes is the content
// inside it (async option lists, a wizard step switch, a validation message)
// and the viewport — observe both, since neither fires a scroll event.
// VDialog renders its content lazily, so start observing when the inner
// wrapper actually mounts, not when modelValue flips.
const cardRef = ref<{ $el: unknown } | null>(null);
let cardHeight = 0;
let innerWidth = 0;
let heightMotion: Animation | null = null;
let observer: ResizeObserver | null = null;
watch(innerRef, (inner) => {
  observer?.disconnect();
  observer = null;
  cardHeight = 0;
  const el = bodyEl();
  if (!inner || !el || typeof ResizeObserver === "undefined") return;
  observer = new ResizeObserver((entries) => {
    if (entries.some((entry) => entry.target === inner)) easeHeight(inner);
    if (!heightMotion) measure();
  });
  observer.observe(el);
  observer.observe(inner);
  measure();
});

// Content growing or shrinking (a section folding open, a wizard step) eases the
// card to its new height instead of jumping there in one frame (CORE-204). The
// observer runs after layout and before paint, so the card already has its new
// height: animate from the old one (FLIP). A width change (viewport resize, the
// enter transition) only records the height.

function easeHeight(inner: HTMLElement) {
  const card: unknown = cardRef.value?.$el;
  if (!(card instanceof HTMLElement)) return;
  const width = inner.offsetWidth;
  const widthChanged = width !== innerWidth;
  innerWidth = width;
  // Mid-animation, start from what is on screen, not from the last target.
  const from = heightMotion ? card.offsetHeight : cardHeight;
  heightMotion?.cancel();
  heightMotion = null;
  // offsetHeight, not the bounding box: the enter transition scales the card.
  const to = card.offsetHeight;
  cardHeight = to;
  if (!from || widthChanged || Math.abs(to - from) < 1) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const motion = card.animate(
    [{ height: `${from}px` }, { height: `${to}px` }],
    {
      duration: 240,
      easing: "cubic-bezier(0.2, 0, 0, 1)", // M3 standard
    },
  );
  heightMotion = motion;
  motion.onfinish = motion.oncancel = () => {
    if (heightMotion !== motion) return;
    heightMotion = null;
    measure();
  };
}

onBeforeUnmount(() => {
  observer?.disconnect();
  heightMotion?.cancel();
});

defineExpose({ bodyEl, measure });
</script>
