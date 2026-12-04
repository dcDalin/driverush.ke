/**
 * The end of a free level whose "Next" would lead into a lock (the
 * roundabout's, routes' or parking's free first level, or the free mock
 * test): the pass, offered right there, at the moment the learner has just
 * shown they can do it (owner, 2026-12-03: after value, leading with what
 * they did). A guest goes to `/pass` too; it shows the price first and
 * asks for an account only to pay.
 *
 * It stands where Next would, so it always shows there; it also counts as
 * the session's one offer (`claimOffer`), so home and the course map do
 * not offer again. Only for a learner without a pass, in a build with
 * accounts (`useNextNeedsPass`).
 */
import * as React from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { analytics } from "~/lib/analytics";
import { useSession } from "~/lib/auth/session";
import { doneCount, type Level, unitOf } from "~/lib/board/curriculum";
import { passHref, usePaywall } from "~/lib/board/use-paywall";
import { claimOffer } from "~/lib/pass/offer";
import { noteOfferShown } from "~/lib/pass/offer-shown";
import { useCourseProgress } from "~/lib/use-course-progress";
import { cn } from "~/lib/utils";

/** Whether the level after this one is locked for this learner, now. */
export function useNextNeedsPass(next: Level | undefined): boolean {
  const paywall = usePaywall();
  return Boolean(next && paywall.on && paywall.ready && paywall.walled(next));
}

export function FreeDoneOffer({
  next,
  onDark = false,
  className,
}: {
  next: Level;
  /** Over the game's dark panel: the gold button and light words. */
  onDark?: boolean;
  className?: string;
}) {
  const session = useSession();
  const saved = useCourseProgress();
  const done = saved ? doneCount(saved) : 0;
  const mock = next.kind === "mock";
  const signedIn = session.status === "signed-in";
  const noted = React.useRef(false);
  React.useEffect(() => {
    if (noted.current) return;
    noted.current = true;
    try {
      claimOffer(window.sessionStorage, "level_done");
    } catch {
      // Storage blocked: nothing to note.
    }
    noteOfferShown({ surface: "level_done", signed_in: signedIn });
  }, [signedIn]);
  return (
    <div className={cn("grid gap-2.5", className)}>
      <p
        className={cn(
          "m-0 text-center text-[14px] leading-snug",
          onDark ? "text-white/80" : "text-ink-2",
        )}
      >
        <strong className={onDark ? "text-white" : "text-ink"}>
          {mock
            ? "That was your free mock test."
            : done > 0
              ? `You've passed ${done} ${done === 1 ? "level" : "levels"}.`
              : "That's the free part of this unit done."}
        </strong>{" "}
        {mock
          ? "A pass gives you every mock test you want before the real one."
          : `Level ${next.n} and the rest of ${unitOf(next).title.toLowerCase()} open with a pass.`}
      </p>
      <Button
        asChild
        variant={onDark ? "game-gold" : "rush"}
        size="lg"
        className="h-auto min-h-12 w-full py-2 text-center leading-snug whitespace-normal"
      >
        <Link
          to={passHref(next)}
          onClick={() => {
            analytics.offerClicked({
              surface: "level_done",
              signed_in: signedIn,
            });
            analytics.passOfferClicked({
              surface: "level_done",
              signed_in: signedIn,
            });
          }}
        >
          Get the full course
          <Icon icon={ArrowRightIcon} size={16} className="shrink-0" />
        </Link>
      </Button>
    </div>
  );
}
