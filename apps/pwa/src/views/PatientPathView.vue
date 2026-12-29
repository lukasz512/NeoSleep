<template>
  <div class="patient-path" data-testid="patient-path">
    <header class="patient-path__head">
      <h1>{{ t("patientPath.title") }}</h1>
      <span class="patient-path__count">{{ t("patientPath.stageOf", { n: current + 1, total: stages.length }) }}</span>
      <PatientDemoChip v-if="PATH_IS_SAMPLE" />
    </header>

    <ol class="patient-path__list">
      <li
        v-for="(s, i) in stages"
        :key="s.key"
        class="patient-path__stage pk-card pk-card--enter"
        :class="{ 'patient-path__stage--current': i === current, 'patient-path__stage--done': i < current }"
        :style="{ '--i': i }"
        :aria-current="i === current ? 'step' : undefined"
        :data-testid="`patient-path-stage-${s.key}`"
        :data-state="i < current ? 'done' : i === current ? 'current' : 'upcoming'"
      >
        <div class="patient-path__row">
          <span class="patient-path__orb" aria-hidden="true">
            <svg v-if="i < current" viewBox="0 0 24 24" width="22" height="22"><path d="M5 13l4 4L19 7" /></svg>
            <svg v-else viewBox="0 0 24 24" width="22" height="22"><path :d="s.icon" /></svg>
          </span>
          <span class="patient-path__label">
            <b>{{ t(`patientPath.stage.${s.key}`) }}</b>
            <span class="patient-path__when">{{ i < current ? t("patientPath.done") : i === current ? t("patientPath.now") : t("patientPath.later") }}</span>
          </span>
        </div>
        <ul v-if="i <= current" class="patient-path__steps">
          <li v-for="st in s.steps" :key="st.key" class="patient-path__step" :class="{ 'patient-path__step--done': st.done }">
            <span class="patient-path__tick" aria-hidden="true">
              <svg v-if="st.done" viewBox="0 0 24 24" width="16" height="16"><path d="M5 13l4 4L19 7" /></svg>
            </span>
            {{ t(`patientPath.step.${st.key}`) }}
          </li>
        </ul>
        <p v-else class="patient-path__locked" data-testid="patient-path-locked">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3" /></svg>
          {{ t("patientPath.locked") }}
        </p>
      </li>
    </ol>

    <section v-if="current >= 2" class="patient-path__order pk-card pk-card--enter" data-testid="patient-path-order">
      <div class="patient-path__orderhead">
        <b>{{ t("patientPath.orderTitle", { name: t(`patientPath.order.${order.nameKey}`) }) }}</b>
        <PatientDemoChip v-if="PATH_IS_SAMPLE" />
      </div>
      <p>{{ t(`patientPath.orderStatus.${order.statusKey}`) }}</p>
      <AppButton color="primary" size="large" block class="text-none" @click="goOrder">{{ t("patientPath.makeOrder") }}</AppButton>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import AppButton from "../components/AppButton.vue";
import PatientDemoChip from "../components/PatientDemoChip.vue";
import { CURRENT_STAGE, PATH_IS_SAMPLE, PATH_STAGES, SAMPLE_ORDER } from "../patient/pathSample";

/** Treatment path: stages with done/current/upcoming marks. Sample data until the backend exists (CORE-771). */
const { t } = useI18n();
const stages = PATH_STAGES;
const current = CURRENT_STAGE;
const order = SAMPLE_ORDER;

// Ordering is not in v1; the button is a placeholder for the prototype.
function goOrder(): void {}
</script>

<style scoped>
.patient-path {
  padding: 24px 16px 112px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 560px;
  margin: 0 auto;
}
.patient-path__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 12px;
}
.patient-path h1 {
  font-size: 1.75rem;
  margin: 0;
  flex: 1 1 auto;
}
.patient-path__count {
  font-size: 14px;
  color: var(--pk-sub, #222e2c);
}
.patient-path__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.patient-path__stage {
  padding: 16px;
  animation-delay: calc(var(--i, 0) * 60ms);
}
.patient-path__stage--current {
  box-shadow: inset 0 0 0 2px var(--pk-pri, #0b6b62), 0 22px 44px -18px var(--pk-shade, rgba(8, 42, 39, 0.22));
}
.patient-path__stage--done {
  opacity: 0.85;
}
.patient-path__row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.patient-path__orb {
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--pk-soft, rgba(11, 107, 98, 0.13));
  color: var(--pk-pri, #0b6b62);
}
.patient-path__stage--current .patient-path__orb {
  background: var(--pk-pri, #0b6b62);
  color: var(--pk-onpri, #fff);
}
.patient-path svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.patient-path__label {
  display: flex;
  flex-direction: column;
  font-size: 16px;
}
.patient-path__when {
  font-size: 14px;
  color: var(--pk-sub, #222e2c);
}
.patient-path__steps {
  list-style: none;
  margin: 12px 0 0;
  padding: 0;
}
.patient-path__step {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  font-size: 16px;
  font-weight: 600;
}
.patient-path__tick {
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 50%;
  border: 2px solid var(--pk-pri, #0b6b62);
  display: flex;
  align-items: center;
  justify-content: center;
}
.patient-path__step--done .patient-path__tick {
  background: var(--pk-pri, #0b6b62);
  color: var(--pk-onpri, #fff);
}
.patient-path__locked {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 0;
  font-size: 14px;
  color: var(--pk-sub, #222e2c);
}
.patient-path__order {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.patient-path__order p {
  margin: 0;
  font-size: 16px;
}
.patient-path__orderhead {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 16px;
}
@media (prefers-reduced-motion: reduce) {
  .patient-path__stage {
    animation: none;
  }
}
</style>
