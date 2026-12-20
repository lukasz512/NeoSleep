import { describe, it, expect, beforeEach, vi } from "vitest";
import { reactive, nextTick } from "vue";

const auth = reactive<{ user: { id: string } | null }>({ user: null });
vi.mock("../stores/auth", () => ({ useAuthStore: () => auth }));

import { setupFormDraftSession } from "./useFormDraftSession";
import { useQuestionnaireDraft, draftKeyFor } from "./useQuestionnaireDraft";
import { formDraftKey, saveFormDraft, loadFormDraft } from "../utils/formDraft";

describe("setupFormDraftSession", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("@CORE-563 AC4 keeps drafts on a reload (initial user) and clears them on sign-out or user switch", async () => {
    auth.user = { id: "u1" };
    const key = formDraftKey("u1", "form.a");
    saveFormDraft("local", key, { name: "x" });
    setupFormDraftSession();
    expect(loadFormDraft("local", key)).not.toBeNull();

    auth.user = null;
    await nextTick();
    expect(loadFormDraft("local", key)).toBeNull();

    auth.user = { id: "u2" };
    await nextTick();
    saveFormDraft("local", key, { name: "y" });
    auth.user = { id: "u3" };
    await nextTick();
    expect(loadFormDraft("local", key)).toBeNull();
  });

  const answers = { snoring: true };

  it("@CORE-654 AC1 removes questionnaire drafts when the user signs out", async () => {
    auth.user = { id: "u1" };
    setupFormDraftSession();
    const draft = useQuestionnaireDraft(await draftKeyFor("t".repeat(43)));
    draft.save("stopBang", { answers, other: "", cursor: 1 });
    auth.user = null;
    await nextTick();
    expect(draft.load("stopBang")).toBeNull();
    expect(Object.keys(localStorage).some((k) => k.startsWith("app-q-draft:"))).toBe(false);
  });

  it("@CORE-654 AC2 removes questionnaire drafts when another user signs in", async () => {
    auth.user = { id: "u1" };
    setupFormDraftSession();
    const draft = useQuestionnaireDraft(await draftKeyFor("t".repeat(43)));
    draft.save("stopBang", { answers, other: "", cursor: 1 });
    auth.user = { id: "u2" };
    await nextTick();
    expect(draft.load("stopBang")).toBeNull();
  });

  it("@CORE-654 AC3 keeps the draft when there is no user (patient phone)", async () => {
    auth.user = null;
    setupFormDraftSession();
    const draft = useQuestionnaireDraft(await draftKeyFor("t".repeat(43)));
    draft.save("stopBang", { answers, other: "", cursor: 1 });
    await nextTick();
    expect(draft.load("stopBang")).not.toBeNull();
  });

  it("@CORE-654 AC4 keeps drafts on a reload of a signed-in user", async () => {
    auth.user = { id: "u1" };
    const draft = useQuestionnaireDraft(await draftKeyFor("t".repeat(43)));
    draft.save("stopBang", { answers, other: "", cursor: 1 });
    setupFormDraftSession();
    await nextTick();
    expect(draft.load("stopBang")).not.toBeNull();
  });
});
