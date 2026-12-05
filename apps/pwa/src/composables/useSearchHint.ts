import { onMounted, onUnmounted, ref, type Ref } from "vue";

/** CORE-351: the magnifier's "there is AI under here" hints. */
export type SearchHintState = "idle" | "intro" | "breath";

/** The shell entrance (AppShell ENTER_TOTAL_DURATION = 1150 ms + two paint frames) must be over first. */
export const HINT_START_DELAY_MS = 1300;
export const INTRO_DURATION_MS = 3200;
export const BREATH_DURATION_MS = 3200;
export const IDLE_BEFORE_BREATH_MS = 30_000;
export const BREATH_MIN_GAP_MS = 300_000;

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"] as const;

interface Options {
  /** Keys the once-per-login-session intro, so a different user on the same tab sees it again. */
  userId: () => string | undefined;
  reducedMotion: () => boolean;
  /** True while the palette is open: nothing animates behind it. */
  paused: () => boolean;
}

function introKey(userId: string | undefined): string {
  return `neo.searchIntro.${userId ?? "anon"}`;
}

function alreadyPlayed(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function markPlayed(key: string): void {
  try {
    sessionStorage.setItem(key, "1");
  } catch {
    // benign: storage blocked, the intro may replay
  }
}

export function useSearchHint(options: Options): { state: Ref<SearchHintState> } {
  const state = ref<SearchHintState>("idle");
  let lastBreathAt = -Infinity;
  let startTimer: number | undefined;
  let endTimer: number | undefined;
  let idleTimer: number | undefined;

  function play(kind: Exclude<SearchHintState, "idle">, duration: number): void {
    state.value = kind;
    window.clearTimeout(endTimer);
    endTimer = window.setTimeout(() => {
      state.value = "idle";
    }, duration);
  }

  function scheduleIdle(delay: number): void {
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(onIdle, delay);
  }

  function onIdle(): void {
    if (options.reducedMotion() || options.paused() || state.value !== "idle") {
      scheduleIdle(IDLE_BEFORE_BREATH_MS);
      return;
    }
    const wait = lastBreathAt + BREATH_MIN_GAP_MS - Date.now();
    if (wait > 0) {
      scheduleIdle(wait);
      return;
    }
    lastBreathAt = Date.now();
    play("breath", BREATH_DURATION_MS);
    scheduleIdle(IDLE_BEFORE_BREATH_MS);
  }

  function onActivity(): void {
    scheduleIdle(IDLE_BEFORE_BREATH_MS);
  }

  onMounted(() => {
    const key = introKey(options.userId());
    startTimer = window.setTimeout(() => {
      if (options.reducedMotion() || options.paused() || alreadyPlayed(key)) return;
      markPlayed(key);
      play("intro", INTRO_DURATION_MS);
    }, HINT_START_DELAY_MS);
    scheduleIdle(HINT_START_DELAY_MS + INTRO_DURATION_MS + IDLE_BEFORE_BREATH_MS);
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, { passive: true });
  });

  onUnmounted(() => {
    window.clearTimeout(startTimer);
    window.clearTimeout(endTimer);
    window.clearTimeout(idleTimer);
    for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity);
  });

  return { state };
}
