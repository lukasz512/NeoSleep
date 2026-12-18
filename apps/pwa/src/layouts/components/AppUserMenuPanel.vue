<template>
  <!-- NEO-102 (final): who you are; one row per setting with its name on the
       left and one-tap icons on the right (theme: sun / moon / auto, language:
       flags); the two account actions as a matching pair of buttons, log out
       told apart only by colour; the app version as the last line. -->
  <div
    :key="locale"
    class="user-menu"
    :aria-label="t('user.user.menu')"
  >
    <!-- NEO-154 / NEO-161: text left, avatar right — the app bar's avatar
         flies in and grows into the card's top-right corner, inset like the
         rest of the card's content (data-motion marks what AppGlassPopover's
         CSS motion moves). -->
    <div class="user-menu__identity">
      <div class="user-menu__who">
        <span class="user-menu__name" data-motion="name">{{ name }}</span>
        <span v-if="email && email !== name" class="user-menu__email" data-motion="extra">{{ email }}</span>
        <span class="user-menu__role">
          <span data-motion="role">{{ roleLabel }}</span>
          <span v-if="region" class="user-menu__region" data-motion="extra">{{ region }}</span>
        </span>
      </div>
      <!-- CORE-114: a signed-in user's avatar carries their role badge. -->
      <AppAvatar
        v-if="role"
        :name="name"
        entity-type="user"
        :role="role"
        :role-label="roleLabel"
        :size="avatarSize"
        class="user-menu__avatar"
        data-motion="avatar"
      />
      <VAvatar v-else :size="avatarSize" color="primary" class="user-menu__avatar" data-motion="avatar">
        <span class="text-body-medium font-weight-bold">{{ initials }}</span>
      </VAvatar>
    </div>

    <div class="user-menu__settings" data-motion="row">
      <div class="user-menu__setting">
        <span :id="themeLabelId" class="user-menu__setting-name">{{ t('user.settings.theme') }}</span>
        <div
          role="radiogroup"
          class="user-menu__choices"
          :aria-labelledby="themeLabelId"
          data-testid="user-menu-theme"
        >
          <button
            v-for="option in themeOptions"
            :key="option.value"
            type="button"
            role="radio"
            class="user-menu__choice"
            :class="{ 'user-menu__choice--on': option.value === themePreference }"
            :aria-checked="option.value === themePreference"
            :aria-label="option.label"
            :title="option.label"
            @click="$emit('set-theme', option.value)"
          >
            <AppIcon :name="option.icon" class="user-menu__choice-icon" />
          </button>
        </div>
      </div>
      <div class="user-menu__setting">
        <span :id="languageLabelId" class="user-menu__setting-name">{{ t('user.settings.language') }}</span>
        <div
          role="radiogroup"
          class="user-menu__choices"
          :aria-labelledby="languageLabelId"
          data-testid="user-menu-language"
        >
          <!-- Native names in the label: someone who switched to a language
               they can't read must still be able to find their own. -->
          <button
            v-for="lang in LANGUAGE_OPTIONS"
            :key="lang.id"
            type="button"
            role="radio"
            class="user-menu__choice"
            :class="{ 'user-menu__choice--on': lang.id === locale }"
            :aria-checked="lang.id === locale"
            :aria-label="lang.nativeLabel"
            :title="lang.nativeLabel"
            @click="onLocaleChange(lang.id)"
          >
            <AppFlag :locale="lang.id" />
          </button>
        </div>
      </div>
    </div>

    <!-- NEO-87 (variant E): always reachable while the app isn't added yet,
         so "Later" on the card is never a dead end. Opens the same card. -->
    <!-- Extra rows under the settings — the patient page's links (NEO-126). -->
    <slot name="links" />

    <button
      v-if="accountActions && installMethod"
      type="button"
      class="user-menu__row"
      data-motion="row"
      data-testid="app-install-menu-item"
      @click="cardOpen = true; $emit('close')"
    >
      <AppIcon name="install" class="user-menu__action-icon" />
      {{ t(`layout.install.title.${device.form}`) }}
    </button>

    <!-- CORE-412: how see-through the glass is. Stays open while dragging so the
         change can be seen on the card itself. -->
    <div
      v-if="accountActions"
      class="user-menu__row user-menu__row--slider"
      data-motion="row"
      data-testid="user-menu-transparency"
    >
      <AppIcon name="circle-half" class="user-menu__action-icon" />
      <span :id="transparencyLabelId" class="user-menu__setting-name">{{ t('user.settings.transparency') }}</span>
      <input
        type="range"
        class="user-menu__slider"
        min="0"
        max="100"
        step="1"
        :value="glassTransparency"
        :aria-label="t('user.settings.transparency')"
        :aria-valuetext="`${glassTransparency}%`"
        @input="onTransparencyInput"
      >
    </div>

    <button
      v-if="accountActions && role === 'admin'"
      type="button"
      class="user-menu__row"
      data-motion="row"
      data-testid="user-menu-app-theme"
      @click="$emit('open-theme'); $emit('close')"
    >
      <AppIcon name="circle-half" class="user-menu__action-icon" />
      {{ t('user.settings.appTheme') }}
    </button>

    <button
      v-if="accountActions"
      type="button"
      class="user-menu__row"
      data-motion="row"
      data-testid="user-menu-report-problem"
      @click="$emit('report-problem'); $emit('close')"
    >
      <AppIcon name="feedback" class="user-menu__action-icon" />
      {{ t('report.menu.feedback') }}
    </button>

    <button
      v-if="accountActions && hasReports"
      type="button"
      class="user-menu__row"
      data-motion="row"
      data-testid="user-menu-my-reports"
      @click="$emit('my-reports'); $emit('close')"
    >
      <AppIcon name="view-list" class="user-menu__action-icon" />
      {{ t('report.menu.myReports') }}
    </button>

    <div v-if="accountActions" class="user-menu__actions" :class="{ 'user-menu__actions--single': !canChangePassword }" data-motion="row">
      <button
        v-if="canChangePassword"
        type="button"
        class="user-menu__action"
        :title="t('user.settings.changePassword')"
        :aria-label="t('user.settings.changePassword')"
        data-testid="user-menu-change-password"
        @click="$emit('change-password'); $emit('close')"
      >
        <AppIcon name="key" class="user-menu__action-icon" />
        {{ t('user.settings.password') }}
      </button>
      <button
        type="button"
        class="user-menu__action user-menu__action--logout"
        data-testid="user-menu-logout"
        @click="$emit('logout'); $emit('close')"
      >
        <AppIcon name="logout" class="user-menu__action-icon" />
        {{ t('user.settings.logOut') }}
      </button>
    </div>

    <div v-if="version" class="user-menu__version" data-motion="row" data-testid="user-menu-version">
      <span>{{ version }}</span>
      <span v-if="channel" class="user-menu__channel">{{ channel }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import { useI18n } from "vue-i18n";
import { GLASS_TRANSPARENCY_DEFAULT, type ThemePreference } from "@stores";
import { LANGUAGE_OPTIONS } from "@i18n/language-options";
import AppIcon, { type AppIconName } from "../../components/AppIcon.vue";
import AppFlag from "../../components/AppFlag.vue";
import AppAvatar from "../../components/AppAvatar.vue";
import { useInstallPrompt } from "../../composables/useInstallPrompt";

withDefaults(defineProps<{
  name: string;
  email?: string;
  roleLabel: string;
  /** users.role code — draws the role badge on the avatar (CORE-114). Absent for the patient on a QR link. */
  role?: string | null;
  initials: string;
  /** Country code shown as a small tag next to the role (e.g. "MX"). */
  region?: string;
  themePreference: ThemePreference;
  locale: string;
  /** False for Google-only accounts — they have no password to change. */
  canChangePassword: boolean;
  /** "Version 1.1.0.105" — empty hides the line. */
  version: string;
  /** "DEV" / "LOCAL" on non-prod builds, null on prod. */
  channel: string | null;
  /** Header avatar size in px — the app bar avatar grown into the card corner (NEO-161). */
  avatarSize?: number;
  /** Password / log out / install app — false for someone without an account (the patient on a QR link, NEO-126). */
  accountActions?: boolean;
  /** The user has sent at least one report — "My reports" is hidden until then (CORE-158). */
  hasReports?: boolean;
  /** 0 (most opaque) – 100 (most transparent) glass, CORE-412. */
  glassTransparency?: number;
}>(), { email: undefined, region: undefined, role: null, avatarSize: 56, accountActions: true, hasReports: false, glassTransparency: GLASS_TRANSPARENCY_DEFAULT });

const emit = defineEmits<{
  "set-theme": [preference: ThemePreference];
  "set-glass-transparency": [value: number];
  "change-locale": [lang: string];
  "change-password": [];
  "report-problem": [];
  "my-reports": [];
  "open-theme": [];
  logout: [];
  close: [];
}>();

const { t } = useI18n();
const { device, method: installMethod, cardOpen } = useInstallPrompt();
const themeLabelId = useId();
const languageLabelId = useId();
const transparencyLabelId = useId();

function onTransparencyInput(event: Event) {
  emit("set-glass-transparency", Number((event.target as HTMLInputElement).value));
}

// Theme stays open on change so it can be seen and undone in place.
const themeOptions = computed<{ value: ThemePreference; icon: AppIconName; label: string }[]>(() => [
  { value: "light", icon: "sun", label: t("user.settings.theme.light") },
  { value: "dark", icon: "moon", label: t("user.settings.theme.dark") },
  { value: "system", icon: "circle-half", label: t("user.settings.theme.auto") },
]);

// A language change re-renders the whole app, so the menu closes with it.
function onLocaleChange(value: string) {
  emit("change-locale", value);
  emit("close");
}
</script>

<style scoped>
/* The surrounding card (AppGlassPopover) paints the surface, border and corners. */
.user-menu {
  display: flex;
  flex-direction: column;
}

/* The avatar lands on the app bar's avatar: useGlassPopoverMotion's placeCard
   sets how far it sits from the card's top and end edge. */
.user-menu__identity {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: var(--glass-popover-anchor-top, 16px) var(--glass-popover-anchor-end, 16px) 14px 16px;
}

.user-menu__avatar {
  flex-shrink: 0;
}

.user-menu__who {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}

.user-menu__name {
  font-size: 1rem;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-menu__email,
.user-menu__role {
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-menu__role {
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.user-menu__region {
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 0 7px;
  border-radius: 999px;
  background: rgba(var(--v-theme-on-surface), 0.07);
}

.user-menu__settings {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 16px 12px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.user-menu__setting {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.user-menu__setting-name {
  font-size: 0.9375rem;
}

/* One-tap choice group: a tinted track, the chosen one lifts out as a white
   tile. 48×40 per choice keeps every icon a comfortable touch target. */
.user-menu__choices {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.05);
}

.user-menu__choice {
  display: grid;
  place-items: center;
  width: 48px;
  height: 40px;
  border: 0;
  border-radius: 9px;
  background: none;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  cursor: pointer;
  transition: background-color 160ms ease, box-shadow 160ms ease, color 160ms ease;
}

.user-menu__choice:hover:not(.user-menu__choice--on) {
  background: rgba(var(--v-theme-on-surface), 0.05);
}

.user-menu__choice:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}

.user-menu__choice--on {
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-primary));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14);
}

.user-menu__choice-icon {
  width: 22px;
  height: 22px;
}

/* Rows passed in through the #links slot get the same look (:slotted — they belong to the parent's scope). */
.user-menu__row,
:slotted(.user-menu__row) {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 46px;
  padding: 0 16px;
  font: inherit;
  font-size: 0.875rem;
  color: inherit;
  text-align: start;
  background: none;
  border: 0;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  cursor: pointer;
}

.user-menu__row:hover,
:slotted(.user-menu__row:hover) {
  background: rgba(var(--v-theme-on-surface), 0.04);
}

.user-menu__row:focus-visible,
:slotted(.user-menu__row:focus-visible) {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

:slotted(.user-menu__row) {
  width: 100%;
  text-decoration: none;
}

:slotted(.user-menu__row-icon) {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

:slotted(.user-menu__row-note) {
  margin-inline-start: auto;
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

/* CORE-412: the transparency slider row — same track as the choice groups
   (tinted, 12px radius), the thumb is the same lifted glass tile. */
.user-menu__row--slider {
  cursor: default;
}

.user-menu__row--slider:hover {
  background: none;
}

.user-menu__slider {
  flex: 1;
  min-width: 0;
  height: 40px;
  margin: 0;
  background: transparent;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}

.user-menu__slider::-webkit-slider-runnable-track {
  height: 12px;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.12);
}

.user-menu__slider::-moz-range-track {
  height: 12px;
  border-radius: 12px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.12);
}

.user-menu__slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 28px;
  height: 20px;
  margin-top: -4px;
  border: 1px solid var(--glass-edge, rgba(255, 255, 255, 0.55));
  border-radius: 10px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22), var(--glass-rim, none);
}

.user-menu__slider::-moz-range-thumb {
  width: 26px;
  height: 18px;
  border: 1px solid var(--glass-edge, rgba(255, 255, 255, 0.55));
  border-radius: 10px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22), var(--glass-rim, none);
}

.user-menu__slider:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
  border-radius: 12px;
}

/* The two account actions: same shape, size and icon style — log out differs
   only in colour. One full-width button when there's no password to change. */
.user-menu__actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 14px 16px 4px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.user-menu__actions--single {
  grid-template-columns: 1fr;
}

.user-menu__action {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 0;
  height: 44px;
  padding: 0 10px;
  border: 0;
  border-radius: 12px;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  white-space: nowrap;
  color: rgb(var(--v-theme-on-surface));
  background: rgba(var(--v-theme-on-surface), 0.06);
  cursor: pointer;
  transition: background-color 160ms ease;
}

.user-menu__action:hover {
  background: rgba(var(--v-theme-on-surface), 0.1);
}

.user-menu__action:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.user-menu__action--logout {
  color: rgb(var(--v-theme-error-ink));
  background: rgba(var(--v-theme-error), 0.08);
}

.user-menu__action--logout:hover {
  background: rgba(var(--v-theme-error), 0.14);
}

.user-menu__action-icon {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}

.user-menu__version {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px 14px;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: rgba(var(--v-theme-on-surface), 0.62);
}

.user-menu__channel {
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 1px 6px;
  border-radius: 4px;
  color: rgb(var(--v-theme-warning-ink));
  background: rgba(var(--v-theme-warning), 0.14);
}

@media (prefers-reduced-motion: reduce) {
  .user-menu__choice,
  .user-menu__action {
    transition: none;
  }
}
</style>
