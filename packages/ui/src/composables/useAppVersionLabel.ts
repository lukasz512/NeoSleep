import { computed, inject, type ComputedRef } from "vue";
import { useI18n } from "vue-i18n";
import { APP_VERSION_KEY, formatAppNumber } from "@stores";

export interface AppVersionParts {
  /** "Version 1.1.0.12" — empty when the app provides no APP_VERSION_KEY. */
  version: string;
  /** Bare number "1.2.0.561" — what diagnostics send; same string as the badge and the window title. */
  number: string;
  /** "DEV" / "LOCAL" on non-prod builds, null on prod. */
  channel: string | null;
  /** "DEV 1.1.0.12" for the app bar badge (CORE-178), null on prod. */
  badge: string | null;
}

/** The version and the channel as separate pieces, for places that show the
 *  channel on its own (apps/pwa: DEV badge by the logo, version at the foot
 *  of the account menu — NEO-102). */
export function useAppVersionParts(): ComputedRef<AppVersionParts> {
  const { t } = useI18n();
  const appVersion = inject(APP_VERSION_KEY, undefined);
  return computed(() => {
    if (!appVersion) return { version: "", number: "", channel: null, badge: null };
    const { version, build, channel } = appVersion;
    const number = formatAppNumber(appVersion);
    const base = build === null
      ? t("user.login.appVersion", { version })
      : t("user.login.appVersionBuild", { version, build });
    if (channel === "prod") return { version: base, number, channel: null, badge: null };
    const channelLabel = channel === "dev" ? t("user.login.appChannelDev") : t("user.login.appChannelLocal");
    return {
      version: base,
      number,
      channel: channelLabel,
      badge: t("user.login.appChannelBadge", { channel: channelLabel, number }),
    };
  });
}

/** "Version 1.1.0.12 · DEV" — prod shows no channel suffix. Used by
 *  the login badge (AuthView). Empty string when the app provides no
 *  APP_VERSION_KEY, so callers can just v-if on it. */
export function useAppVersionLabel(): ComputedRef<string> {
  const { t } = useI18n();
  const parts = useAppVersionParts();
  return computed(() => {
    const { version, channel } = parts.value;
    if (!version || !channel) return version;
    return t("user.login.appVersionWithChannel", { version, channel });
  });
}
