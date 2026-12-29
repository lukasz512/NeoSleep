import { ref } from "vue";
import { fetchNotices } from "./api";

/** Unread count shown on the Avisos tab; shared by the tab bar and the Avisos view (NEO-346). */
export const unreadNotices = ref(0);

/** Refreshes the count. A failed refresh leaves the badge as it was: it is a hint, never an error. */
export async function refreshUnreadNotices(): Promise<void> {
  try {
    unreadNotices.value = (await fetchNotices()).unread;
  } catch {
    // benign: the badge is a hint; keep the last known count
  }
}
