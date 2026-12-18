/**
 * `/i/:code`, a learner's invite link (owner, 2026-12-03; `docs/invites.md`).
 * Public, no page of its own: a code that can be one is kept in the
 * `dr_ref` cookie (httpOnly, 30 days) with its readable twin, and the friend
 * goes home with `?invited=1`, where the welcome note says a friend invited
 * them (`InviteWelcome`) and `invite_opened` is sent. The code is checked
 * only when it is claimed, after the friend makes an account
 * (`/api/me/referral`): this route reads no database and needs no session.
 * A broken code goes home with nothing set.
 */
import { redirect } from "react-router";

import { PRIVATE_NO_STORE } from "~/lib/http-cache";
import { normaliseInviteCode } from "~/lib/invites/code";
import { secureCookies, setRefCookies } from "~/lib/invites/cookies.server";

import type { Route } from "./+types/invite-link";

/** Where a friend lands: the home page, told who sent them there. */
export const INVITE_LANDING =
  "/?invited=1&utm_source=friend&utm_medium=referral&utm_campaign=learner_invite";

export function loader({ request, params }: Route.LoaderArgs) {
  const code = normaliseInviteCode(params.code);
  const headers = new Headers({ "Cache-Control": PRIVATE_NO_STORE });
  if (!code) return redirect("/", { headers });
  for (const cookie of setRefCookies(code, secureCookies(request)))
    headers.append("Set-Cookie", cookie);
  return redirect(INVITE_LANDING, { headers });
}
