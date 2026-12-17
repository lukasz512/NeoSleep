import { describe, expect, it } from "vitest";
import { getSocialsForRegion, renderEmailLayout } from "@neo/email";

describe("email footer social icons", () => {
  it("@CORE-540 AC1 sizes every social icon in inline CSS, not only in attributes", () => {
    const socials = getSocialsForRegion(null);
    const html = renderEmailLayout({
      bodyHtml: "",
      footerTagline: "",
      footerCities: "",
      footerCopyright: "",
      supportLeadIn: "",
      socials,
    });
    const icons = html.match(/<img[^>]*cid:neosleep-social-[^>]*>/g) ?? [];

    expect(icons).toHaveLength(socials.length);
    for (const icon of icons) {
      expect(icon).toMatch(/style="[^"]*(?<![-\w])width:36px;[^"]*(?<![-\w])height:36px;/);
    }
  });
});
