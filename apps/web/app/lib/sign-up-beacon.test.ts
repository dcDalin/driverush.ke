import { describe, expect, it } from "vitest";

import {
  SIGNED_UP_COOKIE,
  signedUpCookie,
  signedUpFrom,
  signUpMethodOf,
} from "./sign-up-beacon";

describe("sign-up beacon", () => {
  it("names Google when the account signs in with it", () => {
    expect(signUpMethodOf(["email", "google"])).toBe("google");
    expect(signUpMethodOf(["email"])).toBe("email");
    expect(signUpMethodOf(undefined)).toBe("email");
  });

  it("is a short cookie the page can read, Secure on https", () => {
    const cookie = signedUpCookie("google", true);
    expect(cookie).toContain(`${SIGNED_UP_COOKIE}=google`);
    expect(cookie).toContain("Max-Age=600");
    expect(cookie).toContain("Secure");
    expect(cookie).not.toMatch(/HttpOnly/i);
    expect(signedUpCookie("email", false)).not.toContain("Secure");
  });

  it("reads the method back, and nothing else", () => {
    expect(signedUpFrom(`a=1; ${SIGNED_UP_COOKIE}=email; b=2`)).toBe("email");
    expect(signedUpFrom(`${SIGNED_UP_COOKIE}=google`)).toBe("google");
    expect(signedUpFrom(`${SIGNED_UP_COOKIE}=evil`)).toBeNull();
    expect(signedUpFrom("x_dr_signed_up=email")).toBeNull();
    expect(signedUpFrom("")).toBeNull();
  });
});
