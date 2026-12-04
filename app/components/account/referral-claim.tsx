/**
 * The two ends of a friend's invite link in the shell (owner, 2026-12-03;
 * `docs/invites.md`), each mounted once:
 *
 *   - `InviteWelcome`: a visitor who came through `/i/<code>` lands with
 *     `?invited=1`. They hear that a friend invited them (a guest is offered
 *     an account), `invite_opened` is sent, and the address loses the flag.
 *   - `ReferralClaim`: once someone is signed in and the readable
 *     `dr_ref_pending` cookie says a claim waits, it asks
 *     `/api/me/referral` once, which records who invited them (a new
 *     account only) and clears the cookies.
 */
import * as React from "react";
import { useFetcher, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

import { analytics } from "~/lib/analytics";
import { signUpHref } from "~/lib/auth/hrefs";
import { useSession } from "~/lib/auth/session";
import { claimPending } from "~/lib/invites/code";
import type { action } from "~/routes/api/me.referral";

export const REFERRAL_PATH = "/api/me/referral";

export function InviteWelcome() {
  const session = useSession();
  const navigate = useNavigate();
  const done = React.useRef(false);

  React.useEffect(() => {
    if (done.current || session.status === "loading") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("invited") !== "1") return;
    done.current = true;
    analytics.inviteOpened();
    url.searchParams.delete("invited");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    // Someone already in an account was not brought by the link: no note.
    if (session.status === "signed-in") return;
    toast("A friend invited you to DriveRush", {
      description:
        "Practise the board, the road signs and theory, free. Make an account to keep your progress.",
      duration: 12000,
      action:
        session.status === "signed-out"
          ? {
              label: "Make an account",
              onClick: () => void navigate(signUpHref("/home")),
            }
          : undefined,
    });
  }, [session.status, navigate]);

  return null;
}

export function ReferralClaim() {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.id : null;
  const claim = useFetcher<typeof action>({ key: "referral-claim" });
  const asked = React.useRef<string | null>(null);
  const { submit } = claim;
  // Not on the account pages: /welcome loads the whole page again when it is
  // done, which would take the "You joined through" note with it.
  const onAccountPage =
    /^\/(sign-in|sign-up|welcome|forgot-password|reset-password|auth)(\/|$)/.test(
      useLocation().pathname,
    );

  React.useEffect(() => {
    if (!userId || onAccountPage || asked.current === userId) return;
    if (!claimPending(document.cookie)) return;
    asked.current = userId;
    void submit(null, { method: "post", action: REFERRAL_PATH });
  }, [userId, onAccountPage, submit]);

  const answer = claim.data;
  React.useEffect(() => {
    if (!answer || answer.status === "none" || answer.status === "failed")
      return;
    if (answer.status === "claimed") {
      analytics.referralClaimed({ status: "claimed" });
      // A username (owner, 2026-12-04), or "your friend" when it has none.
      const inviter = /\s/.test(answer.inviter)
        ? answer.inviter
        : `@${answer.inviter}`;
      toast.success(`You joined through ${inviter}'s invite.`);
      return;
    }
    analytics.referralClaimed({ status: "refused", reason: answer.reason });
  }, [answer]);

  return null;
}
