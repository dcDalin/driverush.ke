/**
 * The end of the last free level (or the free mock test), where its "Next"
 * would lead into a lock: the pass, offered right there, at the moment the
 * learner has just shown they can do it (owner, 2026-12-03: easy
 * conversion). A guest goes to `/pass` too; it shows the price first and
 * asks for an account only to pay.
 *
 * Only while passes are on sale and the learner has no pass; otherwise the
 * level's usual Next is shown (`useNextNeedsPass`).
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import { ArrowRightIcon } from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { analytics } from "~/lib/analytics";
import { useSession } from "~/lib/auth/session";
import { COURSE_LEVELS, type Level } from "~/lib/board/curriculum";
import { passHref, usePaywall } from "~/lib/board/use-paywall";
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
  const mock = next.kind === "mock";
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
            : "That's every free level done."}
        </strong>{" "}
        {mock
          ? "A pass gives you every mock test you want before the real one."
          : `A pass opens levels ${next.n} to ${COURSE_LEVELS.length} and every mock test.`}
      </p>
      <Button
        asChild
        variant={onDark ? "game-gold" : "rush"}
        size="lg"
        className="h-auto min-h-12 w-full py-2 text-center leading-snug whitespace-normal"
      >
        <Link
          to={passHref(next)}
          onClick={() =>
            analytics.passOfferClicked({
              surface: "level_done",
              signed_in: session.status === "signed-in",
            })
          }
        >
          Get the full course
          <Icon icon={ArrowRightIcon} size={16} className="shrink-0" />
        </Link>
      </Button>
    </div>
  );
}
