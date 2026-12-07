import { ref, type Ref } from "vue";
import { useRouter } from "vue-router";
import { apiFetch } from "./useApi";
import { useAsyncAction } from "./useAsyncAction";
import { useNotifications, type NotificationIcon } from "./useNotifications";

export interface EntityDeleteOptions {
  /** DELETE endpoint of the opened entity; undefined while it is not loaded. */
  endpoint: () => string | undefined;
  /** Toast text, already translated. */
  successMessage: () => string;
  icon: NotificationIcon;
  /** Shown in the toast as context. */
  name: () => string | undefined;
  /** Route to land on after a successful delete. */
  listRoute: string;
  /** Replaces the default list refresh event (e.g. cache invalidation). */
  onDeleted?: () => void;
}

/**
 * The one delete flow for an opened entity card (CORE-387): confirm state,
 * DELETE call, toast, list refresh, back to the list. Pair with
 * EntityDeleteDialog. Delete lives only in the entity card, never in list menus.
 */
export function useEntityDelete(options: EntityDeleteOptions): {
  showConfirm: Ref<boolean>;
  loading: Ref<boolean>;
  run: () => Promise<void>;
} {
  const router = useRouter();
  const notifications = useNotifications();
  const showConfirm = ref(false);

  const { loading, run } = useAsyncAction(async () => {
    const url = options.endpoint();
    if (!url) return;
    const res = await apiFetch(url, { method: "DELETE" });
    if (!res.ok) return;
    showConfirm.value = false;
    notifications.show(options.successMessage(), "success", undefined, { icon: options.icon, context: options.name() });
    if (options.onDeleted) options.onDeleted();
    else window.dispatchEvent(new Event("entity-list-refresh"));
    await router.push({ name: options.listRoute });
  });

  return { showConfirm, loading, run };
}
