import { describe, expect, it } from "vitest";

import {
  cleanEvent,
  cleanEventUrl,
  insightsAllowedHere,
} from "./vercel-insights";

describe("Vercel's insights", () => {
  it("run in production only, never on the dashboards or tools", () => {
    expect(insightsAllowedHere("/", "production")).toBe(true);
    expect(
      insightsAllowedHere("/help/invites-and-statuses", "production"),
    ).toBe(true);
    expect(insightsAllowedHere("/", "development")).toBe(false);
    expect(insightsAllowedHere("/", "test")).toBe(false);
    for (const page of ["/tools", "/tools/og", "/school/1", "/console"]) {
      expect(insightsAllowedHere(page, "production")).toBe(false);
    }
    // Only whole first parts are closed.
    expect(insightsAllowedHere("/schools-near-me", "production")).toBe(true);
  });

  it("never send a query string or a hash", () => {
    expect(cleanEventUrl("https://driverush.ke/pass?invite=abc#x")).toBe(
      "https://driverush.ke/pass",
    );
    expect(
      cleanEvent({
        type: "pageview",
        url: "https://driverush.ke/sign-in?next=/home",
      }),
    ).toEqual({ type: "pageview", url: "https://driverush.ke/sign-in" });
  });

  it("drop events from pages that are never measured", () => {
    expect(cleanEventUrl("https://driverush.ke/console/schools")).toBeNull();
    expect(
      cleanEvent({ type: "vital", url: "https://driverush.ke/school/9" }),
    ).toBeNull();
  });
});
