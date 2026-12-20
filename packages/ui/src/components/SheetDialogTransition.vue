<template>
  <Transition :css="false" @enter="onEnter" @leave="onLeave">
    <slot />
  </Transition>
</template>

<script setup lang="ts">
import { animate } from "motion";
import { useMotionPreferenceStore } from "@stores";
import { MOTION } from "./motionTokens";

// Phone form dialogs as an M3 bottom sheet (NEO-85): the overlay content
// slides up from below the screen edge and settles without a bounce (a bounce
// would open a gap under the sheet), and leaves faster than it came — things
// leaving shouldn't hold the user up. Passed via VDialog's `transition` prop as
// `sheetDialogTransition` from the sibling module.
const ENTER = { duration: MOTION.durationIn, ease: MOTION.easeOut };
const LEAVE = { duration: MOTION.durationOut, ease: MOTION.easeOut };

const motionPreference = useMotionPreferenceStore();

function onEnter(el: Element, done: () => void): void {
  const htmlEl = el as HTMLElement;
  if (motionPreference.shouldReduceMotion) {
    htmlEl.style.opacity = "1";
    done();
    return;
  }
  animate(htmlEl, { transform: ["translateY(100%)", "translateY(0)"] }, ENTER)
    .finished.then(done)
    .catch(done);
}

function onLeave(el: Element, done: () => void): void {
  if (motionPreference.shouldReduceMotion) {
    done();
    return;
  }
  animate(el as HTMLElement, { transform: ["translateY(0)", "translateY(100%)"] }, LEAVE)
    .finished.then(done)
    .catch(done);
}
</script>
