import { MOVED_MARKER } from "@workspace/session";
import { describe, expect, it } from "vitest";

import { addSessionMove } from "./session-cookies.server";

const request = (cookie: string) =>
  new Request("https://driverush.ke/home", { headers: { Cookie: cookie } });

describe("the session cookies' move to .driverush.ke", () => {
  it("sets an old session again for .driverush.ke and deletes the old one", () => {
    const response = addSessionMove(
      request("sb-ref-auth-token=base64-abc; dr_me=x"),
      new Response("ok"),
      "production",
    );
    const set = response.headers.getSetCookie();
    expect(set).toContainEqual(
      expect.stringMatching(/^sb-ref-auth-token=; Max-Age=0; Path=\/$/),
    );
    expect(set).toContainEqual(
      expect.stringMatching(
        /^sb-ref-auth-token=base64-abc; .*Domain=\.driverush\.ke/,
      ),
    );
    expect(set).toContainEqual(expect.stringContaining(`${MOVED_MARKER}=1`));
    expect(set.some((c) => c.startsWith("dr_me"))).toBe(false);
  });

  it("never overwrites a session this request refreshed", () => {
    const answer = new Response("ok");
    answer.headers.append(
      "Set-Cookie",
      "sb-ref-auth-token=base64-new; Path=/; Domain=.driverush.ke",
    );
    const set = addSessionMove(
      request("sb-ref-auth-token=base64-old"),
      answer,
      "production",
    ).headers.getSetCookie();
    expect(set.filter((c) => c.includes("base64-old"))).toEqual([]);
    expect(set).toContainEqual(
      expect.stringMatching(/^sb-ref-auth-token=; Max-Age=0; Path=\/$/),
    );
  });

  it("does nothing locally or once moved", () => {
    expect(
      addSessionMove(
        request("sb-ref-auth-token=a"),
        new Response("ok"),
        "development",
      ).headers.getSetCookie(),
    ).toEqual([]);
    expect(
      addSessionMove(
        request(`sb-ref-auth-token=a; ${MOVED_MARKER}=1`),
        new Response("ok"),
        "production",
      ).headers.getSetCookie(),
    ).toEqual([]);
  });
});
