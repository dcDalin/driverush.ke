import { describe, expect, it } from "vitest";

import { SIGN_PAGES } from "./road-sign-pages";
import { RENAMED_SIGN_SLUGS, signSlugs } from "./sign-slug";

describe("sign addresses", () => {
  it("names a sign by its name, with its code when the name is taken", () => {
    expect(
      signSlugs([
        { name: "Bend to the left", code: "1.1" },
        { name: "Route confirmatory sign", code: "1.14" },
        { name: "Route confirmatory sign", code: "1.15" },
      ]),
    ).toEqual([
      "bend-to-the-left",
      "route-confirmatory-sign",
      "route-confirmatory-sign-1-15",
    ]);
  });

  it("gives In and Out a real address, and keeps their old ones free", () => {
    const slugs = SIGN_PAGES.map((sign) => sign.slug);
    for (const [old, now] of Object.entries(RENAMED_SIGN_SLUGS)) {
      expect(slugs).toContain(now);
      expect(slugs).not.toContain(old);
    }
  });

  it("every address is unique", () => {
    const slugs = SIGN_PAGES.map((sign) => sign.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
