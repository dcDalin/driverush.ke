/**
 * "Invite a friend: when they get a pass, you get 7 days free." (owner,
 * 2026-12-03), one quiet line on an end card after a three-star level or
 * lesson, for a signed-in learner without a pass, at most once a session
 * (`claimInviteLine`). A line, not a card: it never takes the session's
 * one offer. It links to their invite link (`/account/invites`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { PeopleIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link } from "react-router";

import { analytics } from "~/lib/analytics";
import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { REWARD_LINE } from "~/lib/invites/code";
import { claimInviteLine } from "~/lib/pass/offer";

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function InviteLine({
  stars,
  className,
}: {
  stars: number;
  className?: string;
}) {
  const session = useSession();
  const entitlement = useEntitlement();
  const signedIn = session.status === "signed-in";
  const known = signedIn && entitlement !== null;
  const [shown, setShown] = React.useState(false);
  const decided = React.useRef(false);

  React.useEffect(() => {
    if (decided.current || !known) return;
    decided.current = true;
    if (
      claimInviteLine(sessionStore(), {
        invitesOn: true,
        signedIn,
        full: Boolean(entitlement?.full_access),
        stars,
      })
    )
      setShown(true);
  }, [known, signedIn, entitlement, stars]);

  if (!shown) return null;
  return (
    <p
      className={cn(
        "m-0 flex items-center justify-center gap-1.5 text-[13.5px]",
        className,
      )}
    >
      <Icon icon={PeopleIcon} size={15} className="shrink-0 text-ink-3" />
      <Button
        asChild
        variant="quiet"
        className="h-auto text-[13.5px] whitespace-normal"
      >
        <Link
          to="/account/invites"
          onClick={() =>
            analytics.offerClicked({ surface: "invite", signed_in: true })
          }
        >
          {REWARD_LINE}
        </Link>
      </Button>
    </p>
  );
}
