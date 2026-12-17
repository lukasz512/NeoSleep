<template>
  <Teleport to="body">
    <div class="notif-hub" :class="{ 'notif-hub--mobile': isMobile }">
      <TransitionGroup name="notif" tag="div" class="notif-list">
        <div
          v-for="n in notifications"
          :key="n.id"
          class="notif-toast"
          :class="[`notif-toast--${n.type}`, { 'notif-toast--paused': isHeld(n.id), 'notif-toast--held': heldId === n.id }]"
          :role="n.type === 'error' || n.type === 'warning' ? 'alert' : 'status'"
          @pointerenter="onPointer(n.id, $event, true)"
          @pointerleave="onPointer(n.id, $event, false)"
          @focusin="setHeld(n.id, 'focus', true)"
          @focusout="setHeld(n.id, 'focus', false)"
          @pointerdown="onPointerDown(n.id, $event)"
          @click.capture="onClickCapture"
        >
          <span class="notif-toast__glow" :style="{ animationDuration: `${lifetimeOf(n)}ms` }" />
          <span class="notif-toast__tile">
            <svg class="notif-toast__ring" viewBox="0 0 48 48" aria-hidden="true">
              <circle class="notif-toast__ring-track" cx="24" cy="24" r="22" />
              <circle
                class="notif-toast__ring-progress"
                cx="24"
                cy="24"
                r="22"
                pathLength="1"
                :style="{ animationDuration: `${lifetimeOf(n)}ms` }"
              />
            </svg>
            <AppIcon :name="iconOf(n)" class="notif-toast__icon" />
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

/** Ring icon when the caller didn't say what the toast is about, and always for failures. */
const DEFAULT_ICON_BY_TYPE: Record<NotificationType, NotificationIcon> = {
  success: "check-circle",
  info: "info-circle",
  warning: "alert-triangle",
  error: "alert-circle",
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

/** A warning or error always shows its status shape, so colour is not the only cue (CORE-548). */
function iconOf(n: Notification): NotificationIcon {
  const failed = n.type === "warning" || n.type === "error";
  return failed || !n.icon ? DEFAULT_ICON_BY_TYPE[n.type] : n.icon;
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

// Each toast has its own lifetime (several can be visible at once), so timers
// are tracked per notification id. A held toast (pointer, focus or finger on it)
// keeps the time it had left (CORE-548).
type HoldReason = "pointer" | "focus" | "touch";
interface Countdown {
  handle: ReturnType<typeof setTimeout> | null;
  startedAt: number;
  remaining: number;
}
const timers = new Map<number, Countdown>();
const holds = ref(new Map<number, Set<HoldReason>>());

function isHeld(id: number): boolean {
  return (holds.value.get(id)?.size ?? 0) > 0;
}

function start(id: number, timer: Countdown): void {
  timer.startedAt = Date.now();
  timer.handle = setTimeout(() => dismiss(id), timer.remaining);
}

function pause(timer: Countdown): void {
  if (timer.handle === null) return;
  clearTimeout(timer.handle);
  timer.handle = null;
  timer.remaining -= Date.now() - timer.startedAt;
}

function setHeld(id: number, reason: HoldReason, held: boolean): void {
  // A countdown toast counts toward an event that won't wait, so it never pauses.
  if (!timers.has(id)) return;
  const reasons = holds.value.get(id) ?? new Set<HoldReason>();
  if (held) reasons.add(reason);
  else reasons.delete(reason);
  holds.value.set(id, reasons);
  const timer = timers.get(id)!;
  if (reasons.size) pause(timer);
  else if (timer.handle === null) start(id, timer);
}

/** Mouse only: a finger is handled by the drag below. */
function onPointer(id: number, e: PointerEvent, held: boolean): void {
  if (e.pointerType === "mouse") setHeld(id, "pointer", held);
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
/** The toast under the finger: no transition while it is dragged. */
const heldId = ref<number | null>(null);
/** Set after a real drag so the click that follows doesn't press a button. */
let swallowClick = false;

watch(
  notifications,
  (list) => {
    const liveIds = new Set(list.map((n) => n.id));
    for (const [id, timer] of timers) {
      if (!liveIds.has(id)) {
        pause(timer);
        timers.delete(id);
        holds.value.delete(id);
      }
    }
    if (drag && !liveIds.has(drag.id)) endDrag();
    for (const n of list) {
      // A countdown toast stays until what it announces happens (or the user closes it).
      if (n.countdownMs === undefined && !timers.has(n.id)) {
        const timer: Countdown = { handle: null, startedAt: 0, remaining: lifetimeOf(n) };
        timers.set(n.id, timer);
        start(n.id, timer);
      }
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
  for (const timer of timers.values()) pause(timer);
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
  setHeld(id, "touch", true);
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
  if (ended) setHeld(ended.id, "touch", false);
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("pointercancel", onPointerCancel);
  return ended;
}

function springBack(ended: Drag): void {
  ended.el.style.transform = "";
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

/* Halo toast (CORE-548): a capsule; the time left is a ring around the
   icon and the status is a tinted glow under the card that fades with it. */
.notif-toast {
  --notif-status: var(--pwa-toast-info);
  --notif-status-soft: var(--pwa-toast-info-soft);
  pointer-events: all;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 36px;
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

.notif-toast--success { --notif-status: var(--pwa-toast-success); --notif-status-soft: var(--pwa-toast-success-soft); }
.notif-toast--warning { --notif-status: var(--pwa-toast-warning); --notif-status-soft: var(--pwa-toast-warning-soft); }
.notif-toast--error   { --notif-status: var(--pwa-toast-error);   --notif-status-soft: var(--pwa-toast-error-soft); }

/* A separate layer, so only its opacity animates (never the shadow itself). */
.notif-toast__glow {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: 0 20px 44px -18px var(--notif-status);
  pointer-events: none;
  animation: notif-glow linear forwards;
}

.notif-toast__tile {
  position: relative;
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  color: var(--notif-status);
  display: grid;
  place-items: center;
}

.notif-toast__ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
  /* The progress glow must not be cut off at the svg's square edge. */
  overflow: visible;
  fill: none;
  stroke-width: 2.25;
  stroke-linecap: round;
}

.notif-toast__ring-track {
  stroke: color-mix(in srgb, var(--notif-status) 18%, transparent);
}

.notif-toast__ring-progress {
  stroke: var(--notif-status);
  stroke-dasharray: 1 1;
  filter: drop-shadow(0 0 3px var(--notif-status));
  animation: notif-ring linear forwards;
}

.notif-toast__icon {
  width: 21px;
  height: 21px;
}

.notif-toast--paused .notif-toast__ring-progress,
.notif-toast--paused .notif-toast__glow {
  animation-play-state: paused;
}

/* CORE-545: a saved record pops its check and sends one ripple out of the ring. */
.notif-toast--success .notif-toast__icon {
  animation: notif-success-pop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) 0.15s both;
}
.notif-toast--success .notif-toast__tile::after {
  content: "";
  position: absolute;
  inset: 0;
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
  to   { transform: scale(1.4); opacity: 0; }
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
  border-radius: 999px;
  background: var(--notif-status-soft);
  color: var(--notif-status);
  font: inherit;
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
/* 44px touch targets (CORE-548): the hit area grows, the buttons look the same. */
.notif-toast__action,
.notif-toast__close {
  position: relative;
}
.notif-toast__action::after,
.notif-toast__close::after {
  content: "";
  position: absolute;
  inset: -4px 0;
}
.notif-toast__close::after {
  inset: -8px;
}

.notif-toast__action:hover {
  filter: brightness(0.96);
}

.notif-toast__close {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin-left: -4px;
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

@keyframes notif-ring {
  from { stroke-dashoffset: 0; }
  to   { stroke-dashoffset: 1; }
}

@keyframes notif-glow {
  from { opacity: 0.9; }
  to   { opacity: 0.15; }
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
  /* real 44px boxes here, so the invisible hit areas are not needed */
  .notif-toast__action::after,
  .notif-toast__close::after { content: none; }
  .notif-toast__action { min-height: 44px; }
  .notif-toast__close {
    width: 44px;
    height: 44px;
    margin: -8px -8px -8px -10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .notif-toast { transition: none; }
  .notif-toast__ring-progress { animation: none; }
  .notif-toast__glow { animation: none; opacity: 0.5; }
  .notif-toast--success .notif-toast__icon,
  .notif-toast--success .notif-toast__tile::after { animation: none; }
  .notif-move,
  .notif-leave-active,
  .notif-enter-active { transition: opacity var(--menu-dur-out, 180ms) linear; }
  .notif-enter-from,
  .notif-leave-to,
  .notif-hub--mobile .notif-enter-from,
  .notif-hub--mobile .notif-leave-to { transform: none; }
}
</style>
