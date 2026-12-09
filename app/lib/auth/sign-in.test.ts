import { describe, expect, it } from "vitest";

import { signInErrorMessage } from "~/database/auth/sign-in";

describe("signInErrorMessage", () => {
  it("explains a wrong or expired code", () => {
    expect(
      signInErrorMessage({
        code: "otp_expired",
        status: 403,
        message: "Token has expired or is invalid",
      }),
    ).toMatch(/expired or is wrong/);
  });
  it("explains a wrong password", () => {
    expect(
      signInErrorMessage({
        code: "invalid_credentials",
        status: 400,
        message: "",
      }),
    ).toMatch(/do not match/);
  });
  it("explains too many tries", () => {
    expect(signInErrorMessage({ code: "", status: 429, message: "" })).toMatch(
      /Too many tries/,
    );
  });
  it("falls back to a plain sentence", () => {
    expect(signInErrorMessage(undefined)).toBe(
      "Something went wrong. Try again.",
    );
  });
  it("never uses an em dash", () => {
    for (const code of [
      "otp_expired",
      "invalid_credentials",
      "email_not_confirmed",
      "provider_disabled",
      "x",
    ]) {
      expect(
        signInErrorMessage({ code, status: 400, message: "" }),
      ).not.toContain("—");
    }
  });
});
