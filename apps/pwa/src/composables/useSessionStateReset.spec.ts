import { describe, it, expect, vi } from "vitest";
import { reactive, nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";

const auth = reactive<{ user: { id: string } | null }>({ user: null });
vi.mock("../stores/auth", () => ({ useAuthStore: () => auth }));

import { setupSessionStateReset } from "./useSessionStateReset";
import { useNotificationCenter } from "./useNotificationCenter";
import { usePartnerResources } from "./usePartnerResources";
import { isPlatformAdminUser } from "./usePlatformAdmin";
import { doctorPanelEnabled } from "./useDoctorPanelSwitch";
import { rememberRecordPreview, recordPreviewFor } from "./useRecordPreview";
import { useRolePreviewStore } from "../stores/rolePreview";
import { useEntityCacheStore } from "../stores/entityCache";
import { onSessionReset } from "../utils/sessionReset";

function dirtyEverything() {
  const center = useNotificationCenter();
  center.unreadCount.value = 7;
  center.total.value = 3;
  usePartnerResources().loadError.value = true;
  isPlatformAdminUser.value = true;
  doctorPanelEnabled.value = true;
  rememberRecordPreview("hcp", "1", { title: "A", avatar: { kind: "initials", text: "A" } } as never);
  useRolePreviewStore().setPreviewRole("rep");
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
});
