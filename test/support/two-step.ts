/**
 * The second step of a staff sign-in, done the way the app's
 * `/sign-in/two-step` page does it, for scripts and tests that sign in with
 * a client (owner, 2026-12-06): after the password, a session whose account
 * has an authenticator asks for its code, and a staff role counts only once
 * it is given (aal2). Accounts without one are left as they are.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { LOCAL_STAFF_TOTP_SECRET, totpCode } from "./totp";

export async function completeTwoStep(
  client: SupabaseClient,
  secret = LOCAL_STAFF_TOTP_SECRET,
) {
  const { data: aal, error } =
    await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  if (aal.currentLevel === "aal2" || aal.nextLevel !== "aal2") return;
  const factors = await client.auth.mfa.listFactors();
  if (factors.error) throw factors.error;
  const factor = factors.data.totp[0];
  if (!factor) return;
  const verified = await client.auth.mfa.challengeAndVerify({
    factorId: factor.id,
    code: totpCode(secret),
  });
  if (verified.error) throw verified.error;
}
