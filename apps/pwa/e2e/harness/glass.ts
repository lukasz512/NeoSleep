/**
 * DB-free harness for the Tahoe glass material (CORE-420), served only by the Vite dev server.
 * Renders a real card, context menu, confirm dialog and toast inside the real app shell class
 * (layout-root), so the ambient backdrop and the glass rules are the production ones.
 *
 * `?theme=dark` · `?t=0..100` (transparency, default 60) · `?show=card,menu,dialog,toast`
 */
import { createApp, defineComponent, h, onMounted, ref } from "vue";
import { createPinia } from "pinia";
import { VApp, VCard, VCardText, VCardTitle, VList, VListItem, VMenu, VBtn } from "vuetify/components";
import vuetify, { darkTheme, lightTheme } from "../../src/plugins/vuetify";
import { i18n } from "../../src/plugins/i18n";
import "../../src/styles/theme.scss";
import AppConfirmDialog from "../../src/components/AppConfirmDialog.vue";
import AppNotifications from "../../src/components/AppNotifications.vue";
import { useNotifications } from "../../src/composables/useNotifications";

const params = new URLSearchParams(location.search);
const dark = params.get("theme") === "dark";
const t = Number(params.get("t") ?? 60) / 100;
const show = (params.get("show") ?? "card,menu,dialog,toast").split(",");
vuetify.theme.change(dark ? darkTheme : lightTheme);
document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
document.documentElement.style.setProperty("--glass-t", String(t));
document.getElementById("boot-splash")?.remove();

const Harness = defineComponent({
  setup() {
    const menu = ref(false);
    const dialog = ref(false);
    onMounted(() => {
      menu.value = show.includes("menu");
      dialog.value = show.includes("dialog");
      if (show.includes("toast")) useNotifications().show("Visit saved", "success", "glass-harness", { countdownMs: 600000 });
    });
    return () =>
      h(VApp, { class: "layout-root layout-root--desktop" }, () => [
        h("div", { "data-testid": "harness", style: "min-height:100vh;padding:48px 48px 48px 24px;display:grid;gap:24px;align-content:start;max-width:560px" }, [
          show.includes("card")
            ? h(VCard, { "data-testid": "glass-card" }, () => [h(VCardTitle, null, () => "Patient visit, 14:30"), h(VCardText, null, () => "Sleep study follow-up, Monterrey")])
            : null,
          h(
            VMenu,
            { modelValue: menu.value, "onUpdate:modelValue": (v: boolean) => (menu.value = v), persistent: true, location: "bottom start" },
            {
              activator: ({ props }: { props: Record<string, unknown> }) => h(VBtn, { ...props, "data-testid": "glass-menu-btn" }, () => "Actions"),
              default: () => h(VList, { "data-testid": "glass-menu" }, () => ["Open patient", "Reschedule", "Delete visit"].map((x) => h(VListItem, { title: x }))),
            },
          ),
          h(AppConfirmDialog, { modelValue: dialog.value, persistent: true, title: "Cancel appointment", text: "Cancel this appointment?", secondaryLabel: "Back", primaryLabel: "Confirm" }),
        ]),
        h(AppNotifications),
      ]);
  },
});

createApp(Harness).use(createPinia()).use(vuetify).use(i18n).mount("#app");
