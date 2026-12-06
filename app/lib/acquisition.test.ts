import { describe, expect, it } from "vitest";

import {
  ACQUISITION_COOKIE,
  firstTouchFromCookies,
  firstTouchOf,
  parseFirstTouch,
} from "./acquisition";

describe("the first tagged visit", () => {
  it("keeps a campaign's tags and which ad network's click it was, never the id", () => {
    const touch = firstTouchOf(
      new URL(
        "https://driverush.ke/start?utm_source=tiktok&utm_medium=paid&utm_campaign=launch&ttclid=SECRET",
      ),
      1,
    );
    expect(touch).toEqual({
      s: "tiktok",
      m: "paid",
      c: "launch",
      t: undefined,
      k: "ttclid",
      p: "/start",
      at: 1,
    });
    expect(JSON.stringify(touch)).not.toContain("SECRET");
  });

  it("is nothing on an untagged visit", () => {
    expect(firstTouchOf(new URL("https://driverush.ke/?ref=x"))).toBeNull();
  });

  it("reads back from the cookie, and refuses junk", () => {
    const touch = firstTouchOf(
      new URL("https://driverush.ke/start?fbclid=abc"),
      5,
    )!;
    const header = `a=1; ${ACQUISITION_COOKIE}=${encodeURIComponent(JSON.stringify(touch))}; b=2`;
    expect(firstTouchFromCookies(header)).toMatchObject({
      k: "fbclid",
      p: "/start",
    });
    expect(parseFirstTouch("%7Bnope")).toBeNull();
    expect(parseFirstTouch(encodeURIComponent('{"p":"/"}'))).toBeNull();
  });
});
