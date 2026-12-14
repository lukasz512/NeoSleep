<template>
  <div class="theme-studio">
    <p class="theme-studio__subtitle">{{ t("theme.subtitle") }}</p>

    <section class="theme-studio__section" aria-labelledby="theme-presets-title">
      <h2 id="theme-presets-title" class="theme-studio__heading">{{ t("theme.presets") }}</h2>
      <div class="theme-studio__presets" role="group" :aria-label="t('theme.presets')">
        <button
          v-for="preset in THEME_PRESETS"
          :key="preset.key"
          type="button"
          class="theme-studio__preset"
          :aria-pressed="draft.preset === preset.key"
          :data-testid="`theme-preset-${preset.key}`"
          @click="pickPreset(preset)"
        >
          <span class="theme-studio__mini" :style="miniStyle(preset)" aria-hidden="true">
            <span class="theme-studio__mini-sheet" :style="{ borderRadius: `${Math.round((preset.radius ?? DEFAULT_THEME.radius) / 3)}px` }">
              <span class="theme-studio__mini-btn" :style="{ background: preset.primary }" />
              <span class="theme-studio__mini-dot" :style="{ background: preset.secondary }" />
            </span>
          </span>
          {{ t(`theme.preset.${preset.key}`) }}
        </button>
      </div>
    </section>

    <section class="theme-studio__section" aria-labelledby="theme-fine-title">
      <h2 id="theme-fine-title" class="theme-studio__heading">{{ t("theme.fineTune") }}</h2>

      <label class="theme-studio__row" for="theme-primary">
        <span class="theme-studio__label">{{ t("theme.primary") }}</span>
        <input id="theme-primary" v-model="draft.primary" type="color" data-testid="theme-primary" @input="touched" />
        <code>{{ draft.primary }}</code>
      </label>
      <p v-if="primaryError" class="theme-studio__error" role="alert" data-testid="theme-primary-error">{{ primaryError }}</p>

      <label class="theme-studio__row" for="theme-secondary">
        <span class="theme-studio__label">{{ t("theme.secondary") }}</span>
        <input id="theme-secondary" v-model="draft.secondary" type="color" data-testid="theme-secondary" @input="touched" />
        <code>{{ draft.secondary }}</code>
      </label>

      <div class="theme-studio__row" role="group" :aria-label="t('theme.look')">
        <span class="theme-studio__label">{{ t("theme.look") }}</span>
        <button
          v-for="look in THEME_LOOKS"
          :key="look"
          type="button"
          class="theme-studio__look"
          :aria-pressed="draft.look === look"
          :data-testid="`theme-look-${look}`"
          @click="pickLook(look)"
        >
          {{ t(`theme.look.${look}`) }}
        </button>
      </div>

      <label class="theme-studio__row" for="theme-radius">
        <span class="theme-studio__label">{{ t("theme.radius") }}</span>
        <input id="theme-radius" v-model.number="draft.radius" type="range" min="0" max="24" data-testid="theme-radius" @input="touched" />
        <code>{{ draft.radius }}px</code>
      </label>

      <label class="theme-studio__row" for="theme-intensity">
        <span class="theme-studio__label">{{ t("theme.intensity") }}</span>
        <input id="theme-intensity" v-model.number="draft.intensity" type="range" min="40" max="100" data-testid="theme-intensity" @input="touched" />
        <code>{{ draft.intensity }}%</code>
      </label>

      <p class="theme-studio__contrast" data-testid="theme-contrast">
        {{ t("theme.buttonText", { ratio: buttonContrast.toFixed(1) }) }}
      </p>
    </section>

    <div class="theme-studio__actions">
      <AppButton :disabled="!!primaryError || saving" data-testid="theme-save" @click="save">{{ t("theme.save") }}</AppButton>
      <AppButton variant="outlined" :disabled="saving" data-testid="theme-reset" @click="reset">{{ t("theme.reset") }}</AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useTheme } from "vuetify";
import {
  DEFAULT_THEME,
  THEME_PRESETS,
  THEME_LOOKS,
  auroraBackground,
  contrastRatio,
  applyIntensity,
  onColor,
  primaryProblem,
  type TenantTheme,
  type ThemeLook,
  type ThemePreset,
} from "@brand/themeColors";
import AppButton from "../components/AppButton.vue";
import { useConfigStore } from "../stores/config";
import { applyTenantTheme } from "../utils/applyTenantTheme";
import { useNotifications } from "../composables/useNotifications";

const { t } = useI18n();
const vuetifyTheme = useTheme();
const configStore = useConfigStore();
const { show } = useNotifications();

const draft = reactive<TenantTheme>({ ...(configStore.config.theme ?? DEFAULT_THEME) });
const saving = ref(false);
let saved: TenantTheme | null = configStore.config.theme;

const primaryError = computed(() => (primaryProblem(draft.primary) === "too-light" ? t("theme.tooLight") : null));
const buttonContrast = computed(() => {
  const bg = applyIntensity(draft.primary, draft.intensity);
  return contrastRatio(bg, onColor(bg));
});

/** The app itself is the preview: every change repaints it live until the admin saves or leaves. */
function paint(): void {
  if (!primaryProblem(draft.primary)) applyTenantTheme(vuetifyTheme, { ...draft });
}

function touched(): void {
  draft.preset = null;
  paint();
}

function pickPreset(preset: ThemePreset): void {
  draft.primary = preset.primary;
  draft.secondary = preset.secondary;
  draft.look = preset.look;
  draft.radius = preset.radius ?? DEFAULT_THEME.radius;
  draft.intensity = preset.intensity ?? DEFAULT_THEME.intensity;
  draft.preset = preset.key;
  paint();
}

function pickLook(look: ThemeLook): void {
  draft.look = look;
  touched();
}

/** A preset tile is drawn in its own look: the aurora glow behind a tiny sheet, or a flat tint. */
function miniStyle(preset: ThemePreset): Record<string, string> {
  const dark = document.documentElement.dataset.theme === "dark";
  const intensity = preset.intensity ?? DEFAULT_THEME.intensity;
  return {
    background:
      preset.look === "aurora"
        ? auroraBackground(preset.primary, preset.secondary, intensity, dark ? "dark" : "light")
        : dark ? "#1e1e1e" : "#eef1f0",
  };
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    const stored = await configStore.saveTheme({ ...draft, primary: draft.primary.toLowerCase(), secondary: draft.secondary.toLowerCase() });
    if (stored) {
      saved = stored;
      show(t("theme.saved"), "success");
    }
  } finally {
    saving.value = false;
  }
}

async function reset(): Promise<void> {
  saving.value = true;
  try {
    const stored = await configStore.saveTheme(null);
    if (stored === null) {
      saved = null;
      Object.assign(draft, DEFAULT_THEME);
      applyTenantTheme(vuetifyTheme, null);
      show(t("theme.resetDone"), "success");
    }
  } finally {
    saving.value = false;
  }
}

onMounted(paint);
// Leaving without saving puts back what is stored.
onUnmounted(() => applyTenantTheme(vuetifyTheme, saved));
</script>

<style scoped>
.theme-studio { display: flex; flex-direction: column; gap: 24px; max-width: 640px; }
.theme-studio__subtitle { margin: 0; color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity)); }
.theme-studio__section { display: flex; flex-direction: column; gap: 12px; }
.theme-studio__heading { margin: 0; font-size: 16px; font-weight: 600; }
.theme-studio__presets { display: flex; flex-wrap: wrap; gap: 8px; }
.theme-studio__preset {
  display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; min-height: 44px;
  border: 2px solid transparent; border-radius: var(--pwa-radius); cursor: pointer; font: inherit;
  background: rgb(var(--v-theme-surface-container)); color: rgb(var(--v-theme-on-surface));
}
.theme-studio__preset[aria-pressed="true"] { border-color: rgb(var(--v-theme-primary)); }
.theme-studio__mini { display: grid; place-items: center; width: 64px; height: 44px; border-radius: 10px; border: 1px solid rgb(0 0 0 / 0.15); overflow: hidden; }
.theme-studio__mini-sheet { display: flex; align-items: center; gap: 4px; padding: 5px 6px; background: rgb(255 255 255 / 0.55); backdrop-filter: blur(4px); }
.theme-studio__mini-btn { width: 20px; height: 10px; border-radius: 99px; }
.theme-studio__mini-dot { width: 10px; height: 10px; border-radius: 50%; }
.theme-studio__look {
  min-height: 44px; padding: 0 16px; border: 2px solid transparent; border-radius: var(--pwa-radius); cursor: pointer; font: inherit;
  background: rgb(var(--v-theme-surface-container)); color: rgb(var(--v-theme-on-surface));
}
.theme-studio__look[aria-pressed="true"] { border-color: rgb(var(--v-theme-primary)); }
.theme-studio__row { display: flex; align-items: center; gap: 12px; min-height: 44px; }
.theme-studio__label { flex: 0 0 120px; }
.theme-studio__row input[type="range"] { flex: 1; min-width: 120px; accent-color: rgb(var(--v-theme-primary)); }
.theme-studio__row input[type="color"] { width: 48px; height: 32px; padding: 2px; border: 1px solid rgb(var(--v-theme-outline-variant)); border-radius: 8px; background: none; }
.theme-studio__error { margin: 0; color: rgb(var(--v-theme-error)); }
.theme-studio__contrast { margin: 0; color: rgb(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity)); }
.theme-studio__actions { display: flex; gap: 12px; flex-wrap: wrap; }
</style>
