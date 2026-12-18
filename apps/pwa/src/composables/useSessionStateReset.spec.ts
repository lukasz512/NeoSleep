import { describe, it, expect, vi } from "vitest";
import { reactive, nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";

const auth = reactive<{ user: { id: string } | null }>({ user: null });
vi.mock("../stores/auth", () => ({ useAuthStore: () => auth }));

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("./useApi", async (orig) => ({ ...(await orig<object>()), apiFetch }));

import { setupSessionStateReset } from "./useSessionStateReset";
import { useNotificationCenter } from "./useNotificationCenter";
import { usePartnerResources } from "./usePartnerResources";
import { isPlatformAdminUser } from "./usePlatformAdmin";
import { doctorPanelEnabled } from "./useDoctorPanelSwitch";
import { rememberRecordPreview, recordPreviewFor } from "./useRecordPreview";
import { useRolePreviewStore } from "../stores/rolePreview";
import { useEntityCacheStore } from "../stores/entityCache";
import { onSessionReset } from "../utils/sessionReset";
import { useDocumentInbox } from "./useDocumentInbox";

function dirtyEverything() {
  const center = useNotificationCenter();
  center.unreadCount.value = 7;
  center.total.value = 3;
  usePartnerResources().loadError.value = true;
  isPlatformAdminUser.value = true;
  doctorPanelEnabled.value = true;
  rememberRecordPreview("hcp", "1", { title: "A", avatar: { kind: "initials", text: "A" } } as never);
  useRolePreviewStore().setPreviewRole("rep");
  useDocumentInbox().waiting.value = [{ id: "d1" } as never];
  useDocumentInbox().failed.value = true;
  useEntityCacheStore("hcp").lastSyncedAt = 123 as never;
}

describe("setupSessionStateReset", () => {
  setActivePinia(createPinia());
  auth.user = { id: "u1" };
  setupSessionStateReset();

  it("@CORE-653 AC1 clears notifications, partner resources and record preview on sign-out", async () => {
    dirtyEverything();
    auth.user = null;
    await nextTick();
    const center = useNotificationCenter();
    expect(center.unreadCount.value).toBe(0);
    expect(center.total.value).toBe(0);
    expect(center.items.value).toEqual([]);
    expect(usePartnerResources().loadError.value).toBe(false);
    expect(recordPreviewFor("hcp", "1")).toBeNull();
    expect(useDocumentInbox().waiting.value).toEqual([]);
    expect(useDocumentInbox().failed.value).toBe(false);
  });

  it("@CORE-653 AC2 turns the platform-admin and doctor-panel flags off on sign-out", async () => {
    auth.user = { id: "u1" };
    await nextTick();
    dirtyEverything();
    auth.user = null;
    await nextTick();
    expect(isPlatformAdminUser.value).toBe(false);
    expect(doctorPanelEnabled.value).toBe(false);
  });

  it("@CORE-653 AC3 clears the admin role preview on sign-out", async () => {
    auth.user = { id: "u1" };
    await nextTick();
    dirtyEverything();
    auth.user = null;
    await nextTick();
    expect(useRolePreviewStore().previewRole).toBeNull();
  });

  it("@CORE-653 AC4 clears the previous user's state when another user signs in directly", async () => {
    auth.user = { id: "u1" };
    await nextTick();
    dirtyEverything();
    auth.user = { id: "u2" };
    await nextTick();
    expect(useNotificationCenter().unreadCount.value).toBe(0);
    expect(isPlatformAdminUser.value).toBe(false);
  });

  it("@CORE-653 AC5 does not reset on the initial user or when the same user stays signed in", async () => {
    auth.user = { id: "u1" };
    await nextTick();
    const reset = vi.fn();
    const off = onSessionReset(reset);
    auth.user = { id: "u1" };
    await nextTick();
    expect(reset).not.toHaveBeenCalled();
    off();
  });

  it("@CORE-653 AC6 a response that lands after sign-out does not refill the emptied state", async () => {
    auth.user = { id: "u1" };
    await nextTick();
    let finish: (res: unknown) => void = () => {};
    apiFetch.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const pending = useNotificationCenter().refresh();
    auth.user = null;
    await nextTick();
    finish({ ok: true, json: async () => ({ count: 9 }) });
    await pending;
    expect(useNotificationCenter().unreadCount.value).toBe(0);
  });

  it("@CORE-653 AC6 the next user's first resources load fetches again instead of reusing the previous user's cache", async () => {
    auth.user = { id: "u1" };
    await nextTick();
    const body = { resources: [], mediaToken: "t" };
    apiFetch.mockResolvedValue({ ok: true, json: async () => body });
    apiFetch.mockClear();
    await usePartnerResources().load("pl");
    auth.user = null;
    await nextTick();
    auth.user = { id: "u2" };
    await nextTick();
    await usePartnerResources().load("pl");
    expect(apiFetch).toHaveBeenCalledTimes(2);
  });
});
