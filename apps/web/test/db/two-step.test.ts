/**
 * Two-step sign-in for DriveRush staff through the real Auth API (owner,
 * 2026-12-06): a password alone carries no staff role, in the token or in
 * the database; the authenticator's code does. A new staff member sets an
 * authenticator up and gets in with its first code. Learners are never
 * asked. Needs the local stack (`npm run db:reset`).
 */
import { describe, expect, it } from "vitest";

import { totpCode } from "../support/totp";
import { completeTwoStep } from "../support/two-step";
import {
  anonClient,
  makeAccount,
  SEED_PASSWORD,
  serviceClient,
} from "./helpers";

function roleOf(accessToken: string | undefined) {
  const payload = (accessToken ?? "").split(".")[1] ?? "";
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
    user_role?: string;
    aal?: string;
  };
}

async function passwordOnly(email: string) {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({
    email,
    password: SEED_PASSWORD,
  });
  if (error) throw error;
  return client;
}

describe("staff give an authenticator code", () => {
  it("counts su only after the code", async () => {
    const su = await passwordOnly("su@driverush.test");
    const before = await su.auth.getSession();
    expect(roleOf(before.data.session?.access_token)).toMatchObject({
      user_role: "user",
      aal: "aal1",
    });
    const refused = await su.rpc("admin_payment_totals");
    expect(refused.error?.code).toBe("42501");

    await completeTwoStep(su);
    const after = await su.auth.getSession();
    expect(roleOf(after.data.session?.access_token)).toMatchObject({
      user_role: "driverush_su",
      aal: "aal2",
    });
    const allowed = await su.rpc("admin_payment_totals");
    expect(allowed.error).toBeNull();
  });

  it("lets new staff set an authenticator up, then counts them", async () => {
    const me = await makeAccount("two-step-staff");
    const granted = await serviceClient()
      .from("user_roles")
      .insert({ user_id: me.id, role: "driverush_admin" });
    expect(granted.error).toBeNull();
    const staff = await passwordOnly(me.email);
    expect((await staff.rpc("admin_payment_totals")).error?.code).toBe("42501");

    const enrolled = await staff.auth.mfa.enroll({ factorType: "totp" });
    expect(enrolled.error).toBeNull();
    const verified = await staff.auth.mfa.challengeAndVerify({
      factorId: enrolled.data!.id,
      code: totpCode(enrolled.data!.totp.secret),
    });
    expect(verified.error).toBeNull();
    expect((await staff.rpc("admin_payment_totals")).error).toBeNull();
  });

  it("never asks a learner", async () => {
    const learner = await makeAccount("two-step-learner");
    const { data } =
      await learner.client.auth.mfa.getAuthenticatorAssuranceLevel();
    expect(data).toMatchObject({ currentLevel: "aal1", nextLevel: "aal1" });
  });
});
