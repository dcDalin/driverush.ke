import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { LOCAL_STAFF_TOTP_SECRET, totpCode } from "../support/totp";

describe("authenticator codes", () => {
  it("matches RFC 6238's SHA-1 test vectors", () => {
    // The RFC's secret "12345678901234567890" in base32, 8 digits cut to 6.
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(totpCode(secret, 59_000)).toBe("287082");
    expect(totpCode(secret, 1_111_111_109_000)).toBe("081804");
    expect(totpCode(secret, 1_234_567_890_000)).toBe("005924");
  });

  it("is the secret the local seed gives the demo staff", () => {
    const seed = readFileSync("../../supabase/seeds/local_demo.sql", "utf8");
    expect(seed).toContain(`'${LOCAL_STAFF_TOTP_SECRET}'`);
  });
});
