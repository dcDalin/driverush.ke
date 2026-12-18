import { describe, expect, it } from "vitest";

import {
  readStopToken,
  sameBytes,
  signStopToken,
} from "~shared/email-token.ts";

const secret = "a-test-secret-of-enough-length-1234567890";
const user = "3f8d7ce4-4f15-41de-b225-38f4071af31b";

describe("the stop-these-emails token", () => {
  it("reads back who and which kind", async () => {
    const token = await signStopToken({ user, kind: "learner_joined" }, secret);
    expect(await readStopToken(token, secret)).toMatchObject({
      user,
      kind: "learner_joined",
    });
  });

  it("refuses another secret, a changed payload and a forged signature", async () => {
    const token = await signStopToken({ user, kind: "learner_joined" }, secret);
    expect(
      await readStopToken(token, "another-secret-entirely-1234567890"),
    ).toBeNull();
    const [payload, signature] = token.split(".");
    const forged = btoa(
      JSON.stringify({ user, kind: "bank_to_check", at: Date.now() }),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(await readStopToken(`${forged}.${signature}`, secret)).toBeNull();
    expect(await readStopToken(`${payload}.AAAA`, secret)).toBeNull();
    expect(await readStopToken(`${payload}`, secret)).toBeNull();
    expect(await readStopToken(`${token}.extra`, secret)).toBeNull();
  });

  it("lasts a year, no longer", async () => {
    const now = Date.now();
    const old = await signStopToken(
      { user, kind: "learner_joined" },
      secret,
      now - 366 * 864e5,
    );
    expect(await readStopToken(old, secret, now)).toBeNull();
    const recent = await signStopToken(
      { user, kind: "learner_joined" },
      secret,
      now - 300 * 864e5,
    );
    expect(await readStopToken(recent, secret, now)).not.toBeNull();
  });

  it("compares bytes whatever their lengths", () => {
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(
      true,
    );
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(
      false,
    );
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(
      false,
    );
  });
});
