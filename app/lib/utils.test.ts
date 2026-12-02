import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("lets a later corner win over the house's soft one", () => {
    expect(cn("rounded-soft", "rounded-full")).toBe("rounded-full");
  });

  it("keeps one lip colour and one lip size", () => {
    expect(cn("lip-tile", "lip-tile-picked")).toBe("lip-tile-picked");
    expect(cn("lip-rush lip-sm", "lip-lg")).toBe("lip-rush lip-lg");
  });
});
