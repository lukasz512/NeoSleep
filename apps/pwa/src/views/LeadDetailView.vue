<template>
  <div class="view-detail">
    <FormRenderer
      v-model="showEditModal"
      :fields="leadFormFields"
      :initial-data="lead ?? undefined"
      title-key="user.leads.form.title"
      edit-title-key="user.leads.form.editTitle"
      submit-label-key="user.leads.form.submit"
      edit-submit-label-key="user.leads.form.editSubmit"
      avatar-entity-type="lead"
      @submit="onLeadSubmit"
    />
    <FormRenderer
      v-model="showMoveToDoctorsModal"
      :fields="hcpFormFields"
      :derive="hcpFormDerive"
      :initial-data="moveToDoctorsInitialData"
      title-key="user.hcp.form.title"
      submit-label-key="user.hcp.form.submit"
      verify-info-key="user.leads.form.verifyDataInfo"
      avatar-entity-type="hcp"
      @submit="onContactSubmit"
    />
    <FormRenderer
      v-model="showInviteModal"
      :fields="partnerInviteFormFields"
      :initial-data="inviteInitialData"
      title-key="user.leads.form.inviteTitle"
      submit-label-key="user.leads.form.inviteSubmit"
      avatar-entity-type="lead"
      @submit="onInviteSubmit"
    />
    <FormRenderer
      v-model="showConvertToPatientModal"
      :fields="patientFormFields"
      :derive="patientFormDerive"
      :initial-data="convertToPatientInitialData"
      title-key="app.patients.form.title"
      submit-label-key="app.patients.form.submit"
      verify-info-key="user.leads.form.verifyDataInfo"
      avatar-entity-type="patient"
      @submit="onConvertToPatientSubmit"
    />
    <EventForm
      v-model="showEventForm"
      :initial-data="eventFormInitial"
      @submit="onEventFormSubmit"
    />

    <AppInlineAlert
      v-if="isOffline"
      type="warning"
      class="view-detail__offline-banner"
      :text="t('app.common.offlineShowingCached')"
    />
    <ItemDetailLayout
      :has-content="!!lead"
      :loading="loading"
      :load-error="loadFailed"
      :load-error-cause="loadFailure"
      :back-route="backRoute"
      :back-label="t('user.leads.detail.back')"
      :record-title="lead?.name ?? ''"
      :details-skeleton="false"
      :not-found-label="t('user.leads.detail.notFound')"
      @retry="loadLead"
    >

      <!-- Actions on the right — for a doctor-type lead, Send Offer and Invite
           to Partner are the two-step conversion pipeline, so they lead. -->
      <template v-if="lead" #header-actions>
        <VTooltip
          v-if="
            lead && lead.type === 'doctor' && lead.email && !isConverted(lead)
          "
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AppButton
              v-bind="tooltipProps"
              icon
              variant="flat"
              size="large"
              :class="entityActionBtnClass('sendOffer')"
              :aria-label="t('user.leads.detail.sendOffer')"
              @click="onSendOffer"
            >
              <AppIcon
                :name="entityActionIcon('sendOffer')"
                class="view-item__action-icon"
              />
            </AppButton>
          </template>
          <span>{{ t("user.leads.detail.sendOffer") }}</span>
        </VTooltip>
        <VTooltip
          v-if="lead && lead.type === 'doctor' && !isConverted(lead)"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AppButton
              v-bind="tooltipProps"
              icon
              variant="flat"
              size="large"
              :class="entityActionBtnClass('inviteToPartner')"
              :aria-label="t('user.leads.detail.inviteToPartner')"
              @click="onInvitePartner"
            >
              <AppIcon
                :name="entityActionIcon('inviteToPartner')"
                class="view-item__action-icon"
              />
            </AppButton>
          </template>
          <span>{{ t("user.leads.detail.inviteToPartner") }}</span>
        </VTooltip>
        <VTooltip location="bottom">
          <template #activator="{ props: tooltipProps }">
            <AppButton
              v-bind="tooltipProps"
              icon
              variant="flat"
              size="large"
              :class="entityActionBtnClass('scheduleVisit')"
              :aria-label="t('user.detail.scheduleVisit')"
              @click="onScheduleVisit"
            >
              <AppIcon
                :name="entityActionIcon('scheduleVisit')"
                class="view-item__action-icon"
              />
            </AppButton>
          </template>
          <span>{{ t("user.detail.scheduleVisit") }}</span>
        </VTooltip>
        <VTooltip
          v-if="lead && lead.type === 'doctor' && !isConverted(lead)"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AppButton
              v-bind="tooltipProps"
              icon
              variant="flat"
              size="large"
              :class="entityActionBtnClass('moveToDoctors')"
              :aria-label="t('user.leads.detail.moveToDoctors')"
              @click="onMoveToDoctors"
            >
              <AppIcon
                :name="entityActionIcon('moveToDoctors')"
                class="view-item__action-icon"
              />
            </AppButton>
          </template>
          <span>{{ t("user.leads.detail.moveToDoctors") }}</span>
        </VTooltip>
        <VTooltip
          v-if="lead && lead.type === 'patient' && !isConverted(lead)"
          location="bottom"
        >
          <template #activator="{ props: tooltipProps }">
            <AppButton
              v-bind="tooltipProps"
              icon
              variant="flat"
              size="large"
              :class="entityActionBtnClass('convertToPatient')"
              :aria-label="t('user.leads.detail.convertToPatient')"
              @click="onConvertToPatient"
            >
              <AppIcon
                :name="entityActionIcon('convertToPatient')"
                class="view-item__action-icon"
              />
            </AppButton>
          </template>
          <span>{{ t("user.leads.detail.convertToPatient") }}</span>
        </VTooltip>
        <VTooltip v-if="isAdmin" location="bottom">
          <template #activator="{ props: tooltipProps }">
            <AppButton
              v-bind="tooltipProps"
              icon
              variant="flat"
              size="large"
              :class="entityActionBtnClass('edit')"
              :aria-label="t('user.leads.detail.edit')"
              @click="onEdit"
            >
              <AppIcon
                :name="entityActionIcon('edit')"
                class="view-item__action-icon"
              />
            </AppButton>
          </template>
          <span>{{ t("user.leads.detail.edit") }}</span>
        </VTooltip>
        <VTooltip v-if="isAdmin" location="bottom">
          <template #activator="{ props: tooltipProps }">
            <AppButton
              v-bind="tooltipProps"
              icon
              variant="flat"
              size="large"
              :class="entityActionBtnClass('delete')"
              :aria-label="t('user.leads.actions.delete')"
              @click="showDeleteConfirm = true"
            >
              <AppIcon
                :name="entityActionIcon('delete')"
                class="view-item__action-icon"
              />
            </AppButton>
          </template>
          <span>{{ t("user.leads.actions.delete") }}</span>
        </VTooltip>
      </template>

      <template v-if="lead" #record-tile>
        <AppAvatar
          :name="lead.name"
          entity-type="lead"
          :first-name="lead.first_name"
          :last-name="lead.last_name"
          :lead-source="lead.source"
          :size="48"
        />
      </template>
      <template v-if="lead" #record-details>
        <IdentityDetails :details="leadIdentity(lead)" />
      </template>
      <template v-if="lead" #sections>
        <!-- NEO-155: same record layout as patients/doctors (DetailViewTabs +
             view-item rows), instead of the lead's own hand-rolled card. -->
        <DetailViewTabs v-model="activeTab" :tabs="leadTabs">
          <template #details>
            <div v-if="!isInactive(lead)" class="view-item__row">
              <dt class="view-item__label view-item__label--icon"><AppIcon name="mail" />{{ t("user.leads.detail.email") }}</dt>
              <dd class="view-item__value">
                <a v-if="lead.email" :href="`mailto:${lead.email}`" class="view-item__link">{{ lead.email }}</a>
                <span v-else class="view-item__empty">—</span>
              </dd>
            </div>
            <div v-if="!isInactive(lead)" class="view-item__row">
              <dt class="view-item__label view-item__label--icon"><AppIcon name="phone" />{{ t("user.leads.detail.phone") }}</dt>
              <dd class="view-item__value">
                <a v-if="lead.phone" :href="`tel:${lead.phone}`" class="view-item__link">{{ lead.phone }}</a>
                <span v-else class="view-item__empty">—</span>
              </dd>
            </div>
            <div class="view-item__row">
              <dt class="view-item__label">{{ t("user.leads.detail.status") }}</dt>
              <dd class="view-item__value">
                <span :class="['pwa-lead-status-chip', `pwa-lead-status-chip--${leadStatusClass(lead.status)}`]">
                  {{ statusLabel(lead.status) }}
                </span>
              </dd>
            </div>
            <div class="view-item__row">
              <dt class="view-item__label">{{ t("user.leads.form.source") }}</dt>
              <dd class="view-item__value">{{ sourceLabel(lead.source) }}</dd>
            </div>
            <div class="view-item__row">
              <dt class="view-item__label">{{ t("user.leads.detail.institution") }}</dt>
              <dd class="view-item__value">
                <EntityLink
                  :to="leadInstitution(lead) ? hcoListLink(leadInstitution(lead)) : null"
                  :label="leadInstitution(lead)"
                  entity-type="hco"
                />
              </dd>
            </div>
            <div class="view-item__row">
              <dt class="view-item__label">{{ t("user.leads.detail.region") }}</dt>
              <dd class="view-item__value">{{ lead.region || "—" }}</dd>
            </div>
            <div v-if="lead.notes" class="view-item__row">
              <dt class="view-item__label">{{ t("user.leads.detail.notes") }}</dt>
              <dd class="view-item__value">{{ lead.notes }}</dd>
            </div>
          </template>
          <template #notes>
            <PatientNotesPanel entity-type="lead" :entity-id="lead.id" />
          </template>
        </DetailViewTabs>
      </template>
    </ItemDetailLayout>

    <AppConfirmDialog
      v-model="showDeleteConfirm"
      :text="t('user.leads.actions.deleteConfirmText')"
      :secondary-label="t('app.common.cancel')"
      :secondary-color="null"
      :primary-label="t('user.leads.actions.delete')"
      primary-color="error"
      primary-variant="text"
      :loading="deleteLoading"
      max-width="360"
      @secondary="showDeleteConfirm = false"
      @primary="onDelete"
    />

    <AppConfirmDialog
      v-model="showResendOfferConfirm"
      :text="sendOfferText"
      :secondary-label="t('app.common.cancel')"
      :secondary-color="null"
      :primary-label="t('user.leads.detail.sendOffer')"
      :primary-color="null"
      primary-variant="text"
      :loading="sendOfferLoading"
      max-width="360"
      @secondary="showResendOfferConfirm = false"
      @primary="runSendOffer"
    >
      <EmailLanguageSelect v-model="offerLanguage" class="mt-4" />
    </AppConfirmDialog>
  </div>
</template>

<script setup lang="ts">
import { toEncounterBody } from "../utils/encounterMapping";
import { isOfflineError, reportCaught, reportFailedResponse } from "@api";
import { ref, computed, onMounted, watch, defineAsyncComponent } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useAuthStore } from "../stores/auth";
import { apiFetch } from "../composables/useApi";
import { useEntityCacheStore } from "../stores/entityCache";
import { useNotifications } from "../composables/useNotifications";
import { useEntitySubmit } from "../composables/useEntitySubmit";
import { useAsyncAction } from "../composables/useAsyncAction";
import ItemDetailLayout from "../components/ItemDetailLayout.vue";
import AppButton from "../components/AppButton.vue";
import AppConfirmDialog from "../components/AppConfirmDialog.vue";
import AppIcon from "../components/AppIcon.vue";
import GenderIcon from "../components/GenderIcon.vue";
import { getGenderFromName } from "../utils/genderFromName";
import {
  leadStatusClass,
  leadStatusI18nKey,
  leadInstitution,
  leadNationalIds,
} from "../utils/leadStatus";
import { hcoListLink } from "../utils/entityLinks";
import EntityLink from "../components/EntityLink.vue";
import AppAvatar from "../components/AppAvatar.vue";
import IdentityDetails from "../components/IdentityDetails.vue";
import DetailViewTabs from "../components/DetailViewTabs.vue";
import PatientNotesPanel from "../components/patient/PatientNotesPanel.vue";
import { isLeadSource } from "../utils/leadSource";
import { leadFormFields } from "../config/forms/leadForm";
import { hcpFormFields, hcpFormDerive } from "../config/forms/hcpForm";
import { partnerInviteFormFields } from "../config/forms/partnerInviteForm";
import { languageForCountry } from "../config/forms/localeFields";
import EmailLanguageSelect from "../components/questionnaire/EmailLanguageSelect.vue";
import { patientFormFields, patientFormDerive } from "../config/forms/patientForm";
import { createPractitionerFromLead } from "../utils/leadConversion";
import {
  entityActionIcon,
  entityActionBtnClass,
} from "../config/entityActions";
import type { Lead } from "./LeadsView.vue";
import { AppInlineAlert } from "@ui";

const FormRenderer = defineAsyncComponent(
  () => import("../components/FormRenderer.vue"),
);
const EventForm = defineAsyncComponent(
  () => import("../components/EventForm.vue"),
);

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const authStore = useAuthStore();
const notifications = useNotifications();
const { submit } = useEntitySubmit();
const isAdmin = computed(() => authStore.user?.role === "admin" || authStore.user?.role === "manager");

const leadCache = useEntityCacheStore("leads");
const lead = ref<Lead | null>(null);
const loading = ref(true);
/** True while `lead` is being served from the offline cache — see docs/ADR-013-offline-read-cache.md. */
const isOffline = ref(false);
/** True when loadLead() failed for a reason other than a genuine 404 (network/server) — see loadLead(). */
const loadFailed = ref(false);
/** The error behind loadFailed (NEO-81) — lets the error state say offline vs. server problem. */
const loadFailure = ref<unknown>(null);
const showEditModal = ref(false);
const showMoveToDoctorsModal = ref(false);
const showInviteModal = ref(false);
const showConvertToPatientModal = ref(false);
const showEventForm = ref(false);
const showDeleteConfirm = ref(false);
const showResendOfferConfirm = ref(false);
const eventFormInitial = ref<{ start_at: string; end_at: string } | undefined>(
  undefined,
);

/**
 * Stable reference (see hcpFormInitialData in HCPDetailView.vue) — an inline
 * object literal in the template would get a new identity on every re-render,
 * which resets FormRenderer's open form and dirty snapshot together and
 * silently defeats the discard-changes confirmation.
 */
const moveToDoctorsInitialData = computed(() =>
  lead.value
    ? {
        salutation: lead.value.salutation ?? "",
        first_name: lead.value.first_name,
        last_name: lead.value.last_name,
        email: lead.value.email ?? "",
        phone: lead.value.phone ?? "",
        // Pre-fills the clinic combobox with the lead's own institution name —
        // isCreatingNewOrganization() resolves it against the loaded clinic list
        // once options finish loading (see hcpForm.ts).
        organization_id: leadInstitution(lead.value),
        national_ids: leadNationalIds(lead.value),
      }
    : undefined,
);

/** Same stable-reference rationale as moveToDoctorsInitialData above. */
const inviteInitialData = computed(() =>
  lead.value
    ? {
        first_name: lead.value.first_name,
        last_name: lead.value.last_name,
        email: lead.value.email ?? "",
        region: lead.value.region,
        language: languageForCountry(lead.value.region),
        national_ids: leadNationalIds(lead.value),
      }
    : undefined,
);

/** Same stable-reference rationale as moveToDoctorsInitialData above. */
const convertToPatientInitialData = computed(() =>
  lead.value
    ? {
        salutation: lead.value.salutation ?? "",
        first_name: lead.value.first_name,
        last_name: lead.value.last_name,
        email: lead.value.email ?? "",
        phone: lead.value.phone ?? "",
        region: lead.value.region,
      }
    : undefined,
);

const backRoute = computed(() => ({ name: "leads" }));

function statusLabel(status: string): string {
  const key = leadStatusI18nKey(status);
  return key ? t(key) : status || t("user.leads.filters.statusNew");
}

const leadTabs = [
  { value: "details", labelKey: "user.leads.detail.tabs.details" },
  { value: "notes", labelKey: "user.leads.detail.tabs.notes" },
];
const activeTab = ref(typeof route.query.tab === "string" ? route.query.tab : "details");

function sourceLabel(source: string | null | undefined): string {
  return isLeadSource(source) ? t(`user.leads.source.${source}`) : "—";
}

/** One quiet identity line under the name, like doctors/patients: clinic · channel. */
function leadIdentity(l: Lead): string[] {
  const details: string[] = [];
  const institution = leadInstitution(l);
  if (institution) details.push(institution);
  if (isLeadSource(l.source)) details.push(t(`user.leads.source.${l.source}`));
  return details;
}

function isInactive(lead: Lead): boolean {
  return (lead.status || "").toLowerCase() === "inactive";
}

function isConverted(lead: Lead): boolean {
  return (lead.status || "").toLowerCase() === "converted";
}

function onScheduleVisit() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  eventFormInitial.value = {
    start_at: new Date(`${date} 09:00`).toISOString(),
    end_at: new Date(`${date} 10:00`).toISOString(),
  };
  showEventForm.value = true;
}

async function onEventFormSubmit(
  payload: import("../components/EventForm.vue").EventSubmitPayload,
  done: (ok: boolean) => void,
) {
  await submit(
    {
      request: () =>
        apiFetch("/api/v1/encounter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(toEncounterBody(payload)),
        }),
      successMessage: t("user.planner.form.success"),
      icon: "nav-planner",
      context: lead.value?.name,
      errorMessage: t("user.planner.form.errorSave"),
      refresh: false,
    },
    done,
  );
}

function onMoveToDoctors() {
  showMoveToDoctorsModal.value = true;
}

function onInvitePartner() {
  showInviteModal.value = true;
}

async function onInviteSubmit(
  data: Record<string, unknown>,
  done: (ok: boolean) => void,
) {
  const leadId = lead.value?.id;
  if (!leadId) {
    done(false);
    return;
  }
  await submit(
    {
      request: () =>
        apiFetch(`/api/v1/lead/${leadId}/invite`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }),
      successMessage: t("user.leads.form.inviteSuccess"),
      icon: "mail",
      context: lead.value?.name,
      errorMessage: t("user.leads.form.inviteError"),
      onSuccess: () => loadLead(),
    },
    done,
  );
}

async function onContactSubmit(
  data: Record<string, unknown>,
  done: (ok: boolean) => void,
) {
  const leadId = lead.value?.id;
  if (!leadId) {
    done(false);
    return;
  }
  // Conversion (status -> converted, converted_to_id/type/at) now happens
  // atomically server-side via ConvertLeadCommand when lead_id is present —
  // no separate PATCH needed here anymore. createPractitionerFromLead()
  // additionally creates the clinic first when the rep typed a new one
  // (see hcpForm.ts's isCreatingNewOrganization()).
  await submit(
    {
      request: async () => ({ ok: await createPractitionerFromLead(data, leadId) }),
      successMessage: t("user.hcp.form.contactCreated"),
      icon: "nav-hcp",
      context: lead.value?.name,
      errorMessage: t("user.hcp.form.contactError"),
      onSuccess: () => loadLead(),
    },
    done,
  );
}

function onConvertToPatient() {
  showConvertToPatientModal.value = true;
}

async function onConvertToPatientSubmit(
  data: Record<string, unknown>,
  done: (ok: boolean) => void,
) {
  const leadId = lead.value?.id;
  if (!leadId) {
    done(false);
    return;
  }
  // Conversion (status -> converted, converted_to_id/type/at) happens
  // atomically server-side via ConvertLeadCommand when lead_id is present —
  // same pattern as onContactSubmit's Lead->Practitioner conversion above.
  await submit(
    {
      request: () =>
        apiFetch("/api/v1/patient", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...data, lead_id: leadId }),
        }),
      successMessage: t("app.patients.form.success"),
      icon: "nav-patients",
      context: lead.value?.name,
      errorMessage: t("app.patients.form.errorSave"),
      onSuccess: () => loadLead(),
    },
    done,
  );
}


function onEdit() {
  showEditModal.value = true;
}

async function onLeadSubmit(
  data: Record<string, unknown>,
  done: (ok: boolean) => void,
) {
  const id = lead.value?.id;
  if (!id) {
    done(false);
    return;
  }
  await submit(
    {
      request: () =>
        apiFetch(`/api/v1/lead/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }),
      successMessage: t("user.leads.form.editSuccess"),
      icon: "nav-leads",
      context: lead.value?.name,
      errorMessage: t("user.leads.form.errorSave"),
      onSuccess: () => loadLead(),
    },
    done,
  );
}

const offerSentAtLabel = computed(() => {
  const sentAt = lead.value?.metadata?.offerSentAt;
  return typeof sentAt === "string"
    ? new Date(sentAt).toLocaleDateString()
    : "";
});

// CORE-313: the sender sees and can change the language of the offer mail; it starts at the lead's country default.
const offerLanguage = ref("en");
const sendOfferText = computed(() =>
  lead.value?.metadata?.offerSentAt
    ? t("user.leads.detail.sendOfferResendConfirmText", { date: offerSentAtLabel.value })
    : t("user.leads.detail.sendOfferConfirmText", { email: lead.value?.email ?? "" }),
);

const { loading: sendOfferLoading, run: runSendOffer } = useAsyncAction(
  async () => {
    const id = lead.value?.id;
    if (!id) return;
    const res = await apiFetch(`/api/v1/lead/${id}/send-offer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: offerLanguage.value }),
    });
    if (res.ok) {
      lead.value = (await res.json()) as Lead;
      showResendOfferConfirm.value = false;
      notifications.show(t("user.leads.detail.sendOfferSuccess"), "success", undefined, { icon: "mail", context: lead.value?.name });
    }
  },
);

function onSendOffer() {
  offerLanguage.value = languageForCountry(lead.value?.region);
  showResendOfferConfirm.value = true;
}

const { loading: deleteLoading, run: onDelete } = useAsyncAction(async () => {
  const id = lead.value?.id;
  if (!id) return;
  const res = await apiFetch(`/api/v1/lead/${id}`, {
    method: "DELETE",
  });
  if (res.ok) {
    showDeleteConfirm.value = false;
    notifications.show(t("user.leads.actions.deleteSuccess"), "success", undefined, { icon: "nav-leads", context: lead.value?.name });
    window.dispatchEvent(new Event("entity-list-refresh"));
    router.push({ name: "leads" });
  }
});

async function loadLead() {
  const id = route.params.id as string;
  if (!id) {
    loading.value = false;
    return;
  }
  loading.value = true;
  lead.value = null;
  loadFailed.value = false;
  try {
    const res = await apiFetch(`/api/v1/lead/${id}`, { handleErrors: false });
    if (res.ok) {
      lead.value = (await res.json()) as Lead;
      isOffline.value = false;
      void leadCache.cacheOne(lead.value as unknown as Record<string, unknown>);
    } else if (res.status !== 404) {
      // Not a genuine 404 — ItemDetailLayout renders its own "connection
      // problem" + retry state for this (see :load-error), so no separate
      // toast on top of it.
      loadFailure.value = await reportFailedResponse(res, { where: "LeadDetailView.load", path: "/api/v1/lead/:id" });
      loadFailed.value = true;
    }
  } catch (err) {
    reportCaught(err, { where: "LeadDetailView.load" });
    loadFailure.value = err;
    // Only a request that never reached the server may fall back to the cached record (ADR-013) —
    // a bad response or a bug shows the real error instead of stale data.
    const cached = isOfflineError(err) ? await leadCache.readOne(id) : null;
    if (cached) {
      lead.value = cached as unknown as Lead;
      isOffline.value = true;
    } else {
      loadFailed.value = true;
      lead.value = null;
    }
  } finally {
    loading.value = false;
  }
}

onMounted(loadLead);
watch(() => route.params.id, loadLead);
</script>

<style scoped>
.view-detail {
  min-height: 0;
}

.view-detail__offline-banner {
  margin: 0 0 12px;
}

</style>
