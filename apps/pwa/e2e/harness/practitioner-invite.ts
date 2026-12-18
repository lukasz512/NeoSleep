/**
 * DB-free harness for the doctor invite dialog (NEO-273). Mounts the real
 * PractitionerInviteDialog; the caller stubs `/api/v1/practitioner/*`.
 * `?theme=dark`.
 */
import { createApp, defineComponent, h, ref } from "vue";
import { createPinia } from "pinia";
import vuetify, { lightTheme, darkTheme } from "../../src/plugins/vuetify";
import { i18n } from "../../src/plugins/i18n";
import "../../src/styles/theme.scss";
import "../../src/styles/app-responsive.scss";
import PractitionerInviteDialog from "../../src/components/practitioner/PractitionerInviteDialog.vue";

const params = new URLSearchParams(location.search);
vuetify.theme.change(params.get("theme") === "dark" ? darkTheme : lightTheme);

const Harness = defineComponent({
  setup() {
    const open = ref(true);
    return () =>
      h(PractitionerInviteDialog, {
        modelValue: open.value,
        "onUpdate:modelValue": (v: boolean) => (open.value = v),
        practitionerId: "p1",
        isResend: true,
      });
  },
});

createApp(Harness).use(createPinia()).use(vuetify).use(i18n).mount("#app");
document.getElementById("boot-splash")?.remove();
