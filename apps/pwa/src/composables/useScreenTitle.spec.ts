import { describe, it, expect, beforeEach } from "vitest";
import { nextTick, ref, effectScope } from "vue";
import { useScreenTitle, recordScreenTitle } from "./useScreenTitle";

describe("useScreenTitle", () => {
  beforeEach(() => {
    document.title = "NeoSleep PWA";
    recordScreenTitle.value = "";
    document.body.innerHTML = '<div id="main-content" tabindex="-1"></div><button id="nav">nav</button>';
  });

  it("@CORE-562 AC2 names the record, the module and the app, and focuses the new screen's content", async () => {
    const module = ref("Leads");
    const path = ref("/leads");
    const scope = effectScope();
    scope.run(() => useScreenTitle(module, path));
    expect(document.title).toBe("Leads · NeoSleep PWA");
    // First load must not steal focus.
    expect(document.activeElement).toBe(document.body);

    document.getElementById("nav")!.focus();
    path.value = "/leads/7";
    recordScreenTitle.value = "Ana Ruiz";
    await nextTick();
    await nextTick();
    expect(document.title).toBe("Ana Ruiz · Leads · NeoSleep PWA");
    expect(document.activeElement?.id).toBe("main-content");
    scope.stop();
  });
});
