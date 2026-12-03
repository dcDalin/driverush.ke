/**
 * `/api/me/referral`: records who invited the signed-in learner, once,
 * from the code their friend's link left in the `dr_ref` cookie (owner,
 * 2026-12-03; `docs/invites.md`). The browser posts here once after
 * sign-in while the readable `dr_ref_pending` cookie is there
 * (`ReferralClaim`). The database decides (`claim_referral`: a new account,
 * never their own link, once); a final answer, yes or no, clears both
 * cookies, and a fault keeps them for the next page. A resource route: no
 * page of its own.
 */
import { data } from "react-router";

import { claimReferral } from "~/database/referrals/referrals";
import { requireUser } from "~/lib/auth/require.server";
import {
  clearRefCookies,
  readRefCode,
  secureCookies,
} from "~/lib/invites/cookies.server";

import type { Route } from "./+types/me.referral";

export async function action({ request }: Route.ActionArgs) {
  const { supabase, headers } = await requireUser(request);
  const clear = () => {
    for (const cookie of clearRefCookies(secureCookies(request)))
      headers.append("Set-Cookie", cookie);
  };
  const code = readRefCode(request);
  if (!code) {
    clear();
    return data({ status: "none" as const }, { headers });
  }
  const outcome = await claimReferral(supabase, code);
  if (outcome.status === "failed")
    return data(outcome, { status: 503, headers });
  clear();
  return data(outcome, { headers });
}
