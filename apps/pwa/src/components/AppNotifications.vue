<template>
  <Teleport to="body">
    <div class="notif-hub" :class="{ 'notif-hub--mobile': isMobile }">
      <TransitionGroup name="notif" tag="div" class="notif-list">
        <div
          v-for="n in notifications"
          :key="n.id"
          class="notif-toast"
          :class="[`notif-toast--${n.type}`, { 'notif-toast--held': heldId === n.id }]"
          :role="n.type === 'error' || n.type === 'warning' ? 'alert' : 'status'"
          @pointerdown="onPointerDown(n.id, $event)"
          @click.capture="onClickCapture"
        >
          <span class="notif-toast__tile">
            <AppIcon :name="n.icon ?? DEFAULT_ICON_BY_TYPE[n.type]" class="notif-toast__icon" />
            <span class="notif-toast__badge">
              <AppIcon :name="BADGE_BY_TYPE[n.type]" />
            </span>
          </span>
          <span class="notif-toast__text">
            <span class="notif-toast__msg">{{ messageOf(n) }}</span>
            <span v-if="n.context" class="notif-toast__context">{{ n.context }}</span>
          </span>
          <button
            v-if="n.action"
            type="button"
            class="notif-toast__action"
            @click="runAction(n)"
          >
            {{ t(n.action.labelKey) }}
          </button>
          <button
            type="button"
            class="notif-toast__close"
            :aria-label="t('notification.dismiss')"
            @click="dismiss(n.id)"
          >
            <AppIcon name="close" />
          </button>
          <div class="notif-toast__bar" :style="{ animationDuration: `${lifetimeOf(n)}ms` }" />
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";
import { useDebounceFn } from "@vueuse/core";
import AppIcon from "./AppIcon.vue";
import {
  useNotifications,
  type Notification,
  type NotificationIcon,
  type NotificationType,
} from "../composables/useNotifications";
import { MOBILE_BREAKPOINT } from "../config/layout";

const DURATION = 8000;
/** A toast with a button (Retry…) stays longer, so there is time to reach it. */
const ACTION_DURATION = 12_000;
/** Past this many px (or a quick flick) a swiped toast is gone on release. */
const SWIPE_DISMISS_THRESHOLD = 40;
const SWIPE_FLICK_VELOCITY = 0.5; // px per ms
/** A move shorter than this is still a tap. */
const SWIPE_SLOP = 6;
/** A flick has to travel at least this far, so a shaky tap is not one. */
const SWIPE_FLICK_MIN = 16;

/** Tile icon when the caller didn't say what the toast is about. */
const DEFAULT_ICON_BY_TYPE: Record<NotificationType, NotificationIcon> = {
  success: "check-circle",
  info: "info-circle",
  warning: "alert-triangle",
  error: "alert-circle",
};

/** The status itself lives on the small badge in the tile's corner. */
const BADGE_BY_TYPE: Record<NotificationType, NotificationIcon> = {
  success: "check",
  info: "info-mark",
  warning: "exclamation",
  error: "close",
};

const { t } = useI18n();
const { notifications, dismiss } = useNotifications();

// Countdown toasts re-render their `{seconds}` once per tick; the clock only
// runs while at least one of them is on screen.
const COUNTDOWN_TICK_MS = 250;
const now = ref(Date.now());
let countdownClock: ReturnType<typeof setInterval> | null = null;

function secondsLeft(n: Notification): number {
  return Math.max(0, Math.ceil((n.shownAt + (n.countdownMs ?? 0) - now.value) / 1000));
}

function lifetimeOf(n: Notification): number {
  return n.countdownMs ?? (n.action ? ACTION_DURATION : DURATION);
}

function runAction(n: Notification): void {
  dismiss(n.id);
  void n.action?.run();
}

function messageOf(n: Notification): string {
  if (!n.key) return n.message;
  return n.countdownMs === undefined ? t(n.key) : t(n.key, { seconds: secondsLeft(n) });
}

const isMobile = ref(false);
const updateMobile = useDebounceFn(() => {
  if (typeof window === "undefined") return;
  isMobile.value = window.innerWidth < MOBILE_BREAKPOINT;
}, 150);

onMounted(() => {
  updateMobile();
  window.addEventListener("resize", updateMobile);
});
onUnmounted(() => window.removeEventListener("resize", updateMobile));

// Each toast now has its own lifetime (multiple can be visible at once), so
// timers are tracked per notification id rather than one shared timer.
interface Lifetime {
  /** Null while a finger holds the toast. */
  timer: ReturnType<typeof setTimeout> | null;
  startedAt: number;
  left: number;
}
const timers = new Map<number, Lifetime>();

function startTimer(id: number, left: number): void {
  timers.set(id, { timer: setTimeout(() => dismiss(id), left), startedAt: Date.now(), left });
}

function pauseTimer(id: number): void {
  const life = timers.get(id);
  if (!life?.timer) return;
  clearTimeout(life.timer);
  life.timer = null;
  life.left = Math.max(0, life.left - (Date.now() - life.startedAt));
}

function resumeTimer(id: number): void {
  const life = timers.get(id);
  if (life && life.timer === null) startTimer(id, life.left);
}

// ── Swipe to dismiss (touch and pen; a mouse has the close button) ───────
interface Drag {
  id: number;
  el: HTMLElement;
  pointerId: number;
  x0: number;
  y0: number;
  t0: number;
  /** Locked on the first real move, so a toast travels on one line. */
  axis: "x" | "y" | null;
}
let drag: Drag | null = null;
/** The toast under the finger: no transition and no time bar while it is held. */
const heldId = ref<number | null>(null);
/** Set after a real drag so the click that follows doesn't press a button. */
let swallowClick = false;

watch(
  notifications,
  (list) => {
    const liveIds = new Set(list.map((n) => n.id));
    for (const [id, life] of timers) {
      if (!liveIds.has(id)) {
        if (life.timer) clearTimeout(life.timer);
        timers.delete(id);
      }
    }
    if (drag && !liveIds.has(drag.id)) endDrag();
    for (const n of list) {
      // A countdown toast stays until what it announces happens (or the user closes it).
      if (n.countdownMs === undefined && !timers.has(n.id)) startTimer(n.id, lifetimeOf(n));
    }
    const counting = list.some((n) => n.countdownMs !== undefined);
    if (counting && !countdownClock) {
      now.value = Date.now();
      countdownClock = setInterval(() => { now.value = Date.now(); }, COUNTDOWN_TICK_MS);
    } else if (!counting && countdownClock) {
      clearInterval(countdownClock);
      countdownClock = null;
    }
  },
  { immediate: true },
);
onUnmounted(() => {
  endDrag();
  for (const life of timers.values()) if (life.timer) clearTimeout(life.timer);
  timers.clear();
  if (countdownClock) clearInterval(countdownClock);
});

/** A toast is swiped back the way it came (up on a phone, down elsewhere), or sideways. */
function leavesBy(axis: "x" | "y", delta: number): boolean {
  if (axis === "x") return isMobile.value || delta > 0;
  return isMobile.value ? delta < 0 : delta > 0;
}

function offset(axis: "x" | "y", value: string): string {
  return axis === "x" ? `translateX(${value})` : `translateY(${value})`;
}

function onPointerDown(id: number, e: PointerEvent) {
  if (drag || e.pointerType === "mouse") return;
  swallowClick = false;
  drag = { id, el: e.currentTarget as HTMLElement, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, axis: null };
  heldId.value = id;
  pauseTimer(id);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
}

function onPointerMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const dx = e.clientX - drag.x0;
  const dy = e.clientY - drag.y0;
  if (!drag.axis) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_SLOP) return;
    drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
  }
  const delta = drag.axis === "x" ? dx : dy;
  // the way out follows the finger, the other way only gives a little
  drag.el.style.transform = offset(drag.axis, `${leavesBy(drag.axis, delta) ? delta : delta / 4}px`);
}

/** Lets go of the held toast and returns what was being dragged. */
function endDrag(): Drag | null {
  const ended = drag;
  drag = null;
  heldId.value = null;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("pointercancel", onPointerCancel);
  return ended;
}

function springBack(ended: Drag): void {
  ended.el.style.transform = "";
  resumeTimer(ended.id);
}

function onPointerUp(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const ended = endDrag()!;
  const { axis, el, id } = ended;
  if (!axis) return springBack(ended);
  swallowClick = true;
  setTimeout(() => (swallowClick = false), 0);
  const delta = axis === "x" ? e.clientX - ended.x0 : e.clientY - ended.y0;
  const distance = Math.abs(delta);
  const flicked = distance > SWIPE_FLICK_MIN && distance / Math.max(1, e.timeStamp - ended.t0) > SWIPE_FLICK_VELOCITY;
  if (!leavesBy(axis, delta) || (distance <= SWIPE_DISMISS_THRESHOLD && !flicked)) return springBack(ended);
  // the leave transition carries it on from where the finger let go
  el.style.transform = offset(axis, delta < 0 ? "-120%" : "120%");
  el.style.opacity = "0";
  dismiss(id);
}

function onPointerCancel(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  springBack(endDrag()!);
}

function onClickCapture(e: MouseEvent) {
  if (!swallowClick) return;
  e.stopPropagation();
  e.preventDefault();
}
</script>

<style scoped>
.notif-hub {
  position: fixed;
  bottom: 24px;
  right: 24px;
  /* Must beat the highest forced dialog/menu z-index in theme.scss (.v-menu
     at 10002) — a submit error (e.g. from FormRenderer's .form-renderer-dialog)
     needs to be visible while that same dialog is still open, not hidden behind it. */
  z-index: 10010;
  pointer-events: none;
  width: min(400px, calc(100vw - 32px));
}

/* Phone: drop in from the top, clear of the notch and of the bottom nav (CORE-541). */
.notif-hub--mobile {
  top: calc(env(safe-area-inset-top, 0px) + 8px);
  bottom: auto;
  right: 50%;
  transform: translateX(50%);
}

.notif-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* At the top the newest toast is the one nearest the edge. */
.notif-hub--mobile .notif-list {
  flex-direction: column-reverse;
}

/* "Record context" toast (NEO-76): white card; the grey tile says what the
   toast is about, the colored badge on it says how it went. Status color
   appears only on the badge, the action button and the time bar. */
.notif-toast {
  --notif-status: var(--pwa-toast-info);
  --notif-status-soft: var(--pwa-toast-info-soft);
  pointer-events: all;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 10px 12px;
  border-radius: 14px;
  overflow: hidden;
  position: relative;
  /* CORE-550: inverted against the theme so a toast cannot blend into the
     sheet under it (replaces the CORE-412 glass). */
  background: var(--pwa-toast-bg);
  border: 1px solid var(--pwa-toast-border);
  box-shadow: var(--pwa-toast-shadow);
  color: var(--pwa-toast-text);
  font-family: var(--pwa-font-sans);
  user-select: none;
  -webkit-user-select: none;
  /* the finger moves the toast, not the page behind it */
  touch-action: none;
  /* springs back after a swipe that was not far enough */
  transition: transform var(--menu-dur-in, 420ms) var(--menu-spring, cubic-bezier(0.34, 1.3, 0.64, 1));
}

.notif-toast--held { transition: none; }
.notif-toast--held .notif-toast__bar { animation-play-state: paused; }

.notif-toast--success { --notif-status: var(--pwa-toast-success); --notif-status-soft: var(--pwa-toast-success-soft); }
.notif-toast--warning { --notif-status: var(--pwa-toast-warning); --notif-status-soft: var(--pwa-toast-warning-soft); }
.notif-toast--error   { --notif-status: var(--pwa-toast-error);   --notif-status-soft: var(--pwa-toast-error-soft); }

.notif-toast__tile {
  position: relative;
  flex-shrink: 0;
  align-self: flex-start;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--pwa-toast-tile);
  color: var(--pwa-toast-tile-icon);
  display: grid;
  place-items: center;
}

.notif-toast__icon {
  width: 20px;
  height: 20px;
}

.notif-toast__badge {
  position: absolute;
  right: -5px;
  bottom: -5px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--notif-status);
  color: var(--pwa-toast-badge-fg);
  border: 2px solid var(--pwa-toast-bg);
  display: grid;
  place-items: center;
}

.notif-toast__badge :deep(.app-icon) {
  width: 12px;
  height: 12px;
}

/* CORE-545: a saved record pops its check and sends one ripple out. */
.notif-toast--success .notif-toast__badge {
  animation: notif-success-pop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) 0.15s both;
}
.notif-toast--success .notif-toast__badge::after {
  content: "";
  position: absolute;
  inset: -2px;
  border: 2px solid var(--notif-status);
  border-radius: 50%;
  opacity: 0;
  animation: notif-success-ripple 0.7s ease-out 0.45s 2;
}

@keyframes notif-success-pop {
  from { transform: scale(0); }
}
@keyframes notif-success-ripple {
  from { transform: scale(1); opacity: 0.8; }
  to   { transform: scale(2.1); opacity: 0; }
}

.notif-toast__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.notif-toast__msg {
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.35;
}

.notif-toast__context {
  font-size: 0.75rem;
  line-height: 1.35;
  color: var(--pwa-toast-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notif-toast__action {
  flex-shrink: 0;
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: var(--notif-status-soft);
  color: var(--notif-status);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.notif-toast__action:hover {
  filter: brightness(0.96);
}

.notif-toast__close {
  flex-shrink: 0;
  align-self: flex-start;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin: -2px -2px 0 -4px;
  background: none;
  border: none;
  border-radius: 50%;
  color: var(--pwa-toast-text-secondary);
  cursor: pointer;
}
.notif-toast__close :deep(.app-icon) {
  width: 16px;
  height: 16px;
}
.notif-toast__close:hover {
  color: var(--pwa-toast-text);
}

.notif-toast__bar {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 2px;
  background: var(--notif-status);
  opacity: 0.55;
  width: 0;
  animation: notif-bar linear forwards;
}

@keyframes notif-bar {
  from { width: 0; }
  to   { width: 100%; }
}

/* CORE-541: the shared motion (--menu-* tokens). Move: toasts sliding to their new slot. */
.notif-move {
  transition: transform var(--menu-dur-in, 420ms) var(--menu-ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.notif-leave-active {
  transition:
    transform var(--menu-dur-out, 180ms) var(--menu-ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity var(--menu-dur-out, 180ms) linear;
}
.notif-enter-active {
  transition:
    transform var(--menu-dur-in, 420ms) var(--menu-spring, cubic-bezier(0.34, 1.3, 0.64, 1)),
    opacity 120ms linear;
}

/* Desktop (default): slide in/out from the right. */
.notif-enter-from,
.notif-leave-to {
  transform: translateX(48px);
  opacity: 0;
}

/* Phone: from the top, where the hub sits. The container is already centered
   (.notif-hub--mobile above), so a toast only needs the vertical slide. */
.notif-hub--mobile .notif-enter-from,
.notif-hub--mobile .notif-leave-to {
  transform: translateY(-64px);
  opacity: 0;
}

/* Fingers need 44px (CORE-541); the negative margins keep the card compact. */
@media (pointer: coarse) {
  .notif-toast__action { min-height: 44px; }
  .notif-toast__close {
    width: 44px;
    height: 44px;
    margin: -8px -8px -8px -10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .notif-toast { transition: none; }
  .notif-toast__bar { animation: none; width: 100%; opacity: 0.25; }
  .notif-toast--success .notif-toast__badge,
  .notif-toast--success .notif-toast__badge::after { animation: none; }
  .notif-move,
  .notif-leave-active,
  .notif-enter-active { transition: opacity var(--menu-dur-out, 180ms) linear; }
  .notif-enter-from,
  .notif-leave-to,
  .notif-hub--mobile .notif-enter-from,
  .notif-hub--mobile .notif-leave-to { transform: none; }
}
</style>
