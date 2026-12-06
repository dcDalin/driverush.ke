/**
 * Two-step sign-in for DriveRush staff (owner, 2026-12-06): after a
 * password or Google, a code from an authenticator app. Supabase Auth keeps
 * the factor (TOTP) and lifts the session to aal2; a staff role counts only
 * then (`private.signed_in_for_staff`, the access-token hook). Learners and
 * schools never meet it. From the `/sign-in/two-step` page's server action,
 * with the request's client, so the lifted session's cookies go back on the
 * answer. Changes return a Result whose error is a sentence for the page.
 */
import { fail, ok, type Result } from "../result";
import type { TypedSupabaseClient } from "../types";

/** Where a signed-in session stands on its second step. */
export type TwoStepState =
  /** Lifted already (aal2), or nothing to lift: the role counts. */
  | "done"
  /** An authenticator is set up: its code is asked. */
  | "verify"
  /** None yet: one is set up first (the QR code). */
  | "enrol"
  /** Signed in with an emailed code: sign in again with a password or Google. */
  | "sign-in-again";

export async function twoStepState(
  supabase: TypedSupabaseClient,
): Promise<TwoStepState> {
  const { data: aal, error } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  if (aal.currentLevel === "aal2") return "done";
  const firstStep = aal.currentAuthenticationMethods.some((m) => {
    const method = typeof m === "string" ? m : m.method;
    return method === "password" || method === "oauth";
  });
  if (!firstStep) return "sign-in-again";
  return (await verifiedFactorId(supabase)) ? "verify" : "enrol";
}

async function verifiedFactorId(supabase: TypedSupabaseClient) {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return data.totp[0]?.id ?? null;
}

export type Enrolment = {
  factorId: string;
  /** The QR code as an SVG data URL, for the authenticator app to scan. */
  qrCode: string;
  /** The same secret as text, to type in when the camera will not do. */
  secret: string;
};

/**
 * Starts setting up an authenticator: drops any half-made one left by an
 * earlier visit, then makes a new one whose first code finishes it.
 */
export async function startEnrolment(
  supabase: TypedSupabaseClient,
): Promise<Result<Enrolment>> {
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error) return fail("Could not start. Try again.");
  for (const factor of listed.data.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `DriveRush ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data)
    return fail(
      error?.status === 429
        ? "Too many tries. Wait a minute, then try again."
        : "Could not start. Try again.",
    );
  return ok({
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
  });
}

/**
 * Checks a code from the authenticator: the one being set up
 * (`factorId`), else the one already set up. A right code lifts the
 * session to aal2.
 */
export async function verifyTwoStep(
  supabase: TypedSupabaseClient,
  code: string,
  factorId?: string | null,
): Promise<Result<null>> {
  const id = factorId ?? (await verifiedFactorId(supabase));
  if (!id) return fail("Set up your authenticator app first.");
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: id,
    code,
  });
  if (!error) return ok(null);
  if (error.status === 429)
    return fail("Too many tries. Wait a minute, then try again.");
  return fail(
    "That code is wrong or has run out. Use the newest one in the app.",
  );
}
