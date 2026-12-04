import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * CORE-335: a control added next to existing inputs must have the same density,
 * otherwise it renders visibly thinner (CORE-313 shipped a compact select among
 * comfortable fields and no test noticed). Within one .vue file every Vuetify
 * text-like field must use one density. Files that deliberately mix them go in
 * MIXED_ON_PURPOSE with the reason.
 */
const FIELD_TAGS = ["VSelect", "VTextField", "VTextarea", "VAutocomplete", "VCombobox"];
const MIXED_ON_PURPOSE: Record<string, string> = {
  "components/patient/OrthoApneaOrderWizard.vue": "compact number inputs inside the dense splint sequence grid",
};

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return vueFiles(full);
    return full.endsWith(".vue") ? [full] : [];
  });
}

describe("form control density is consistent per file", () => {
  const root = join(__dirname, "..");
  const offenders: string[] = [];
  for (const file of vueFiles(root)) {
    const rel = file.slice(root.length + 1);
    if (rel in MIXED_ON_PURPOSE) continue;
    // Arrow functions in bindings (`(el) => ...`) contain a `>` that would end the tag match early.
    const template = readFileSync(file, "utf8").split("<script")[0].replaceAll("=>", "=:");
    const densities = new Set<string>();
    for (const tag of FIELD_TAGS) {
      for (const m of template.matchAll(new RegExp(`<${tag}\\b[^>]*?/?>`, "gs"))) {
        const d = /\bdensity="(\w+)"/.exec(m[0]);
        densities.add(d ? d[1] : "default");
      }
    }
    if (densities.size > 1) offenders.push(`${rel}: ${[...densities].join(" + ")}`);
  }
  it("@CORE-335 AC3 has no file mixing field densities", () => {
    expect(offenders).toEqual([]);
  });
});
