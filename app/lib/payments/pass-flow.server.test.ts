import { describe, expect, it } from "vitest";

import { callbackUrl } from "./pass-flow.server";

describe("callbackUrl", () => {
  it("returns to /pass/done on the same site, with the level", () => {
    expect(
      callbackUrl("https://driverush.ke/pass?code=HELTZ", "drive-straight"),
    ).toBe("https://driverush.ke/pass/done?level=drive-straight");
    expect(callbackUrl("http://localhost:5730/pass")).toBe(
      "http://localhost:5730/pass/done",
    );
  });
});
