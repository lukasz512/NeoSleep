/**
 * Keeps saved form drafts in step with the auth session (CORE-563): signing
 * out, or a different user signing in, removes every draft so nothing typed by
 * one person is offered to the next on a shared device. The patient's
 * questionnaire drafts (health answers, GDPR Art. 9) go the same way (CORE-654);
 * a patient on their own phone has no user, so theirs are never touched. An initial "no user"
 * (a plain page reload before the session is restored) does NOT clear, or a
 * reload would wipe the very drafts it exists to bring back.
 */
import { watch } from "vue";
import { useAuthStore } from "../stores/auth";
import { clearAllQuestionnaireDrafts } from "./useQuestionnaireDraft";
import { clearAllFormDrafts, purgeExpiredFormDrafts } from "../utils/formDraft";

export function setupFormDraftSession(): void {
  const authStore = useAuthStore();
  let lastUserId: string | null = null;

  purgeExpiredFormDrafts();

  watch(
    () => authStore.user?.id ?? null,
    (userId) => {
      if (lastUserId && userId !== lastUserId) {
        clearAllFormDrafts();
        clearAllQuestionnaireDrafts();
      }
      lastUserId = userId;
    },
    { immediate: true },
  );
}
