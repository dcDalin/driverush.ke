import { describe, expect, it } from "vitest";

import {
  clearRefCookies,
  readRefCode,
  secureCookies,
  setRefCookies,
} from "./cookies.server";

const withCookie = (cookie: string) =>
  new Request("http://localhost/", { headers: { Cookie: cookie } });

describe("the invite cookies", () => {
  it("keeps the code httpOnly for 30 days, with a readable marker", () => {
    const [code, marker] = setRefCookies("AB2CD3EF", true);
    expect(code).toBe(
      "dr_ref=AB2CD3EF; Path=/; Max-Age=2592000; SameSite=Lax; HttpOnly; Secure",
    );
    expect(marker).toBe(
      "dr_ref_pending=1; Path=/; Max-Age=2592000; SameSite=Lax; Secure",
    );
  });

  it("clears both", () => {
    expect(clearRefCookies(false)).toEqual([
      "dr_ref=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly",
      "dr_ref_pending=; Path=/; Max-Age=0; SameSite=Lax",
    ]);
  });

  it("reads only a code that can be one", () => {
    expect(readRefCode(withCookie("x=1; dr_ref=ab2cd3ef"))).toBe("AB2CD3EF");
    expect(readRefCode(withCookie("dr_ref_pending=1"))).toBeNull();
    expect(readRefCode(withCookie("dr_ref=%E0%A4%A"))).toBeNull();
    expect(readRefCode(withCookie("dr_ref=<script>"))).toBeNull();
    expect(readRefCode(new Request("http://localhost/"))).toBeNull();
  });

  it("is Secure in production and over https only", () => {
    const local = new Request("http://localhost/");
    expect(secureCookies(local, { NODE_ENV: "development" })).toBe(false);
    expect(secureCookies(local, { NODE_ENV: "production" })).toBe(true);
    expect(
      secureCookies(new Request("https://staging.driverush.ke/"), {}),
    ).toBe(true);
  });
});
