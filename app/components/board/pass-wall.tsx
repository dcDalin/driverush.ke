/**
 * Shown on the play page in place of a locked level: what the pass opens, and
 * the way to it. Guests sign in first (a pass lives on an account). Dark, like
 * every card over the game.
 */
import * as React from "react";
import { Link } from "react-router";

import { UseOwnProgress } from "~/components/account/my-passes";
import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon, LockIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import type { Level } from "~/lib/board/curriculum";
import { FREE_LEVELS, trackEnded } from "~/lib/board/paywall";
import { passHref } from "~/lib/board/use-paywall";
import { BOARD_PATH } from "~/lib/board-guides";
import { emitEvent } from "~/lib/progress/events/emit";

const SEEN_KEY = "driverush:paywall-seen";

/** Once a day per kind of wall: for the paywall-to-purchase numbers. */
function notePaywallSeen(surface: string) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const key = `${SEEN_KEY}:${surface}`;
    if (window.localStorage.getItem(key) === today) return;
    window.localStorage.setItem(key, today);
    emitEvent("paywall_seen", { payload: { surface } });
  } catch {
    // Storage blocked: not counted.
  }
}

export function PassWall({ level }: { level: Level }) {
  const session = useSession();
  const showSignIn = useSignInSheet((s) => s.show);
  const entitlement = useEntitlement();
  const ended = trackEnded(entitlement);
  const mock = level.kind === "mock";
  const surface = ended ? "ended" : mock ? "mock" : "level";
  React.useEffect(() => notePaywallSeen(surface), [surface]);
  return (
    <div className="dark fixed inset-0 z-50 flex items-center justify-center bg-game/95 p-5 text-ink">
      <div className="grid w-full max-w-sm gap-4 rounded-soft border border-white/20 bg-background p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-soft bg-paper-2 text-ink-2">
            <Icon icon={LockIcon} size={20} />
          </span>
          <div className="min-w-0">
            <h1 className="m-0 text-[19px] leading-tight font-bold">
              {ended
                ? `Your ${entitlement?.school_name ?? ""} pass has ended`
                : mock
                  ? "Another mock test needs a pass"
                  : `Level ${level.n} needs a pass`}
            </h1>
            <p className="mt-1 mb-0 text-[14px] text-ink-2">
              {ended
                ? `Its progress stays saved, to look at. Renew it to play on, or go back to your own progress: levels 1 to ${FREE_LEVELS} and one mock test are free there.`
                : `Levels 1 to ${FREE_LEVELS} and one mock test are free. A pass opens all 59 levels and every mock test for 60 days, through your driving school or on your own.`}
            </p>
          </div>
        </div>
        <div className="grid gap-2">
          {session.status === "signed-in" ? (
            <Button asChild variant="rush" className="min-h-12">
              <Link to={passHref(level)}>
                {ended ? "Renew it" : "Get a pass"}
                <Icon icon={ArrowRightIcon} size={16} />
              </Link>
            </Button>
          ) : (
            <Button
              variant="rush"
              className="min-h-12"
              onClick={() => showSignIn("account")}
            >
              Sign in to get a pass
            </Button>
          )}
          {ended && <UseOwnProgress className="min-h-12" />}
          <Button asChild variant="paper" className="min-h-12">
            <Link to={`${BOARD_PATH}/levels`} replace>
              Back to the levels
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
