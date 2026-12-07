<template>
  <!-- Needs Review: what waits for a person on top, what is merged folded below (CORE-233). -->
  <template v-if="status === 'needs_review'">
    <h3 class="work-cards__group" data-testid="work-review-waiting">
      {{ t("workBoard.review.waiting") }} <span class="work-cards__count">{{ review.waiting.length }}</span>
    </h3>
    <TransitionGroup name="work-card" :css="!reduced">
      <WorkItemCard
        v-for="item in review.waiting"
        :key="item.id"
        :item="item"
        :draggable="draggable"
        @open="(key) => emit('open', key)"
        @move="(key, step) => emit('move', key, step)"
        @label="(name) => emit('label', name)"
      />
    </TransitionGroup>
    <template v-if="review.merged.length">
      <button
        type="button"
        class="work-cards__group work-cards__fold"
        :aria-expanded="mergedOpen"
        data-testid="work-review-merged-toggle"
        @click="mergedOpen = !mergedOpen"
      >
        <VIcon :icon="mergedOpen ? 'mdi-chevron-down' : 'mdi-chevron-right'" size="16" aria-hidden="true" />
        {{ t("workBoard.review.merged") }} <span class="work-cards__count">{{ review.merged.length }}</span>
      </button>
      <template v-if="mergedOpen">
        <TransitionGroup name="work-card" :css="!reduced">
          <WorkItemCard
            v-for="item in review.merged"
            :key="item.id"
            :item="item"
            :draggable="draggable"
            @open="(key) => emit('open', key)"
            @move="(key, step) => emit('move', key, step)"
            @label="(name) => emit('label', name)"
          />
        </TransitionGroup>
      </template>
    </template>
  </template>
  <!-- Backlog: what was set aside as "later" is folded below the rest (CORE-234). -->
  <template v-else-if="status === 'backlog'">
    <TransitionGroup name="work-card" :css="!reduced">
      <WorkItemCard
        v-for="item in backlog.current"
        :key="item.id"
        :item="item"
        :draggable="draggable"
        @open="(key) => emit('open', key)"
        @move="(key, step) => emit('move', key, step)"
        @label="(name) => emit('label', name)"
      />
    </TransitionGroup>
    <template v-if="backlog.later.length">
      <button
        type="button"
        class="work-cards__group work-cards__fold"
        :aria-expanded="laterOpen"
        data-testid="work-backlog-later-toggle"
        @click="laterOpen = !laterOpen"
      >
        <VIcon :icon="laterOpen ? 'mdi-chevron-down' : 'mdi-chevron-right'" size="16" aria-hidden="true" />
        {{ t("workBoard.backlog.later") }} <span class="work-cards__count">{{ backlog.later.length }}</span>
      </button>
      <template v-if="laterOpen">
        <TransitionGroup name="work-card" :css="!reduced">
          <WorkItemCard
            v-for="item in backlog.later"
            :key="item.id"
            :item="item"
            :draggable="draggable"
            @open="(key) => emit('open', key)"
            @move="(key, step) => emit('move', key, step)"
            @label="(name) => emit('label', name)"
          />
        </TransitionGroup>
      </template>
    </template>
  </template>
  <template v-else>
    <TransitionGroup name="work-card" :css="!reduced">
      <WorkItemCard
        v-for="item in items"
        :key="item.id"
        :item="item"
        :draggable="draggable"
        @open="(key) => emit('open', key)"
        @move="(key, step) => emit('move', key, step)"
        @label="(name) => emit('label', name)"
      />
    </TransitionGroup>
    <button v-if="remaining > 0" type="button" class="work-cards__more" data-testid="work-board-more" @click="emit('more', status)">
      {{ t("workBoard.showMore", { count: remaining }) }}
    </button>
  </template>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, TransitionGroup } from "vue";
import { useI18n } from "vue-i18n";
import WorkItemCard from "./WorkItemCard.vue";
import { backlogGroups, reviewGroups } from "../../composables/useWorkBoard";
import type { WorkItem, WorkStatus } from "../../types/workBoard";

/**
 * The cards of one status, for a column, a phone tab or a list section. Needs Review comes in
 * two groups (CORE-233): "Waiting for you" (not merged, or on hold) with the longest wait
 * first, and "Merged, closes by itself", folded until asked. Backlog folds the tickets labeled
 * `later` the same way (CORE-234). A closed status shows the page the server sent and, while
 * `remaining` says more exist, a button that asks for the next page (CORE-195).
 */
const props = withDefaults(defineProps<{ status: WorkStatus; items: readonly WorkItem[]; draggable?: boolean; remaining?: number }>(), {
  draggable: true,
  remaining: 0,
});
const emit = defineEmits<{ open: [key: string]; move: [key: string, step: -1 | 1]; label: [name: string]; more: [status: WorkStatus] }>();
const { t } = useI18n();

/** CORE-405: with prefers-reduced-motion a move or refresh just swaps the cards, no transition. */
const query = typeof window !== "undefined" ? window.matchMedia?.("(prefers-reduced-motion: reduce)") : undefined;
const reduced = ref(query?.matches ?? false);
const onMotionChange = (event: MediaQueryListEvent) => {
  reduced.value = event.matches;
};
query?.addEventListener?.("change", onMotionChange);
onBeforeUnmount(() => query?.removeEventListener?.("change", onMotionChange));

const review = computed(() => reviewGroups(props.items));
const mergedOpen = ref(false);

const backlog = computed(() => backlogGroups(props.items));
const laterOpen = ref(false);
</script>

<style scoped>
.work-card-enter-active,
.work-card-move {
  transition:
    transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1),
    opacity 220ms ease;
}

.work-card-leave-active {
  transition: opacity 120ms ease;
}

.work-card-enter-from {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

.work-card-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .work-card-enter-active,
  .work-card-leave-active,
  .work-card-move {
    transition: none;
  }
}

.work-cards__group {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 4px;
  font: inherit;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-align: start;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.work-cards__fold {
  min-height: 32px;
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.work-cards__fold:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

.work-cards__count {
  margin-inline-start: 4px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.work-cards__more {
  padding: 8px;
  font: inherit;
  font-size: 0.8125rem;
  color: rgb(var(--v-theme-primary));
  background: none;
  border: 0;
  cursor: pointer;
}
</style>
