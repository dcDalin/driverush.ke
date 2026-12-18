/**
 * The owner's own DriveRush su. The repo is public, so the address is never
 * in it: it comes from SEED_SU_EMAIL (set in the gitignored .env.local). The
 * role is granted by the fixture's su through grant_platform_role, as the
 * console would. Staff roles count on a password or Google session and an
 * authenticator code (owner, 2026-12-06), so the account gets a password
 * (SEED_SU_PASSWORD, or the demo password) and the local authenticator
 * secret (LOCAL_STAFF_TOTP_SECRET, `test/support/totp.ts`): add it to your
 * authenticator app once.
 */
import { LOCAL_STAFF_TOTP_SECRET } from "../../../test/support/totp";
import { account, note } from "../ledger";
import { DEMO_PASSWORD, must, signInAs, sql } from "../local";

export async function seedOwnerSu(env: NodeJS.ProcessEnv = process.env) {
  const email = env.SEED_SU_EMAIL?.trim().toLowerCase();
  if (!email) return null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new Error(`SEED_SU_EMAIL is not an email address: ${email}`);
  }
  const password = env.SEED_SU_PASSWORD || DEMO_PASSWORD;
  const userId = await account(email, "DriveRush Owner", password);
  const su = await signInAs("su@driverush.test");
  must(
    "grant_platform_role",
    await su.rpc("grant_platform_role", {
      p_user_id: userId,
      p_role: "driverush_su",
    }),
  );
  await sql`
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at)
    values (gen_random_uuid(), ${userId}, 'Local authenticator', 'totp', 'verified',
            ${LOCAL_STAFF_TOTP_SECRET}, now(), now())`;
  note({
    email,
    who: "DriveRush su (SEED_SU_EMAIL)",
    where: "/console",
    state: env.SEED_SU_PASSWORD
      ? `password from SEED_SU_PASSWORD, code from ${LOCAL_STAFF_TOTP_SECRET}`
      : `demo password, code from ${LOCAL_STAFF_TOTP_SECRET}`,
  });
  return email;
}
