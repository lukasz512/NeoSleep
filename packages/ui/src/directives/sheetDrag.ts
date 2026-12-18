import type { Directive } from "vue";
import { useMotionPreferenceStore } from "@stores";

/**
 * Swipe down to close a phone bottom sheet (CORE-593), once for every sheet:
 * `v-sheet-drag="dismiss"` on the sheet's root. It only acts inside a bottom
 * sheet (`.v-bottom-sheet` or AppFormDialog's `--sheet`), so the same markup on
 * a desktop dialog is inert. The drag starts on the header (or the strip with
 * the grab handle), never on the content, so scrolling stays scrolling.
 *
 * `dismiss(touched)` closes the sheet or asks first; `touched` says the user
 * typed or picked something since it opened. If the sheet is still open after
 * the call, it slides back.
 */
export type SheetDismiss = (touched: boolean) => void;

const SHEET = ".v-bottom-sheet, .pwa-form-dialog--sheet";
const HANDLE = ".app-dialog-header, [data-sheet-handle]";
const CONTROLS = "button, a, input, textarea, select, canvas, [role=slider]";
/** Controls that change a value without firing a native input or change event. */
const PICKERS = ".v-select, .v-autocomplete, .v-combobox, .v-chip, .v-btn-toggle, .app-date-field, canvas";
const HANDLE_ZONE = 56;
const SLOP = 6;

interface State {
  dismiss: SheetDismiss | null;
  touched: boolean;
  panel: HTMLElement | null;
  startX: number;
  startY: number;
  startTime: number;
  dy: number;
  dragging: boolean;
}

const states = new WeakMap<HTMLElement, State>();

function reducedMotion(): boolean {
  return useMotionPreferenceStore().shouldReduceMotion;
}

function scrolledUnder(target: Element, root: HTMLElement): boolean {
  for (let el: Element | null = target; el; el = el === root ? null : el.parentElement) {
    if (el.scrollTop > 0) return true;
  }
  return false;
}

function release(panel: HTMLElement): void {
  panel.style.transition = reducedMotion() ? "" : "translate 200ms cubic-bezier(0.2, 0, 0, 1)";
  panel.style.translate = "";
}

function onStart(root: HTMLElement, state: State, event: TouchEvent): void {
  state.panel = null;
  state.dragging = false;
  state.dy = 0;
  const target = event.target;
  if (!state.dismiss || event.touches.length !== 1 || !(target instanceof Element)) return;
  if (!root.closest(SHEET) || target.closest(CONTROLS)) return;
  const panel = root.closest<HTMLElement>(".v-overlay__content");
  if (!panel) return;
  const { clientX, clientY } = event.touches[0];
  const onHandle = !!target.closest(HANDLE) || clientY - panel.getBoundingClientRect().top <= HANDLE_ZONE;
  if (!onHandle || scrolledUnder(target, root)) return;
  Object.assign(state, { panel, startX: clientX, startY: clientY, startTime: event.timeStamp });
}

function onMove(state: State, event: TouchEvent): void {
  const { panel } = state;
  if (!panel) return;
  const { clientX, clientY } = event.touches[0];
  const dy = clientY - state.startY;
  if (!state.dragging) {
    if (Math.abs(dy) < SLOP && Math.abs(clientX - state.startX) < SLOP) return;
    if (dy <= 0 || Math.abs(clientX - state.startX) > dy) {
      state.panel = null;
      return;
    }
    state.dragging = true;
    panel.style.transition = "none";
  }
  if (event.cancelable) event.preventDefault();
  state.dy = Math.max(0, dy);
  panel.style.translate = `0px ${state.dy}px`;
}

function onEnd(state: State, event: TouchEvent): void {
  const { panel, dragging, dy, dismiss } = state;
  state.panel = null;
  state.dragging = false;
  if (!panel || !dragging) return;
  const threshold = Math.min(96, (panel.offsetHeight || 400) * 0.25);
  const flicked = dy > 48 && dy / Math.max(1, event.timeStamp - state.startTime) > 0.6;
  if (event.type === "touchcancel" || (dy < threshold && !flicked)) {
    release(panel);
    return;
  }
  // The sheet's leave animation is a `transform`, which adds to this `translate`,
  // so it carries on from where the finger let go.
  dismiss?.(state.touched);
  setTimeout(() => {
    if (panel.closest(".v-overlay--active")) release(panel);
  });
}

export const vSheetDrag: Directive<HTMLElement, SheetDismiss | null> = {
  mounted(root, binding) {
    const state: State = {
      dismiss: binding.value,
      touched: false,
      panel: null,
      startX: 0,
      startY: 0,
      startTime: 0,
      dy: 0,
      dragging: false,
    };
    states.set(root, state);
    // An attribute, not a class: Vue rewrites a component root's class on every patch.
    root.toggleAttribute("data-sheet-drag", !!binding.value);
    const touch = () => (state.touched = true);
    root.addEventListener("input", touch);
    root.addEventListener("change", touch);
    root.addEventListener("pointerdown", (e) => {
      if (e.target instanceof Element && e.target.closest(PICKERS)) touch();
    });
    root.addEventListener("touchstart", (e) => onStart(root, state, e), { passive: true });
    root.addEventListener("touchmove", (e) => onMove(state, e), { passive: false });
    root.addEventListener("touchend", (e) => onEnd(state, e));
    root.addEventListener("touchcancel", (e) => onEnd(state, e));
  },
  updated(root, binding) {
    const state = states.get(root);
    if (state) state.dismiss = binding.value;
    root.toggleAttribute("data-sheet-drag", !!binding.value);
  },
};
