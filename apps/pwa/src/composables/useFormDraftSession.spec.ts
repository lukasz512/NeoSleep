import { describe, it, expect, beforeEach, vi } from "vitest";
import { reactive, nextTick } from "vue";

const auth = reactive<{ user: { id: string } | null }>({ user: null });
vi.mock("../stores/auth", () => ({ useAuthStore: () => auth }));

import { setupFormDraftSession } from "./useFormDraftSession";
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
});
