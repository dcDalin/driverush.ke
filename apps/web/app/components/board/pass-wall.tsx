/**
 * Shown on the play page in place of a locked level: what the learner has
 * done, what is free and what the pass opens (`PassCompare`), and the way
 * to it (their school's pass first when one invited them). A guest goes
 * to `/pass` as well: it shows the price first and asks for an account
 * only to pay (a pass lives on an account). Dark, like every card over
 * the game; it scrolls on a short phone.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { LockIcon } from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import * as React from "react";
import { Link } from "react-router";

import { UseOwnProgress } from "~/components/account/my-passes";
import { PassCompare } from "~/components/pass/compare";
import { PassOfferButton } from "~/components/pass/offer-card";
import { useEntitlement } from "~/lib/auth/entitlement";
import { doneCount, type Level, unitOf } from "~/lib/board/curriculum";
import { trackEnded } from "~/lib/board/paywall";
import { passHref } from "~/lib/board/use-paywall";
import { BOARD_PATH } from "~/lib/board-guides";
import { emitEvent } from "~/lib/progress/events/emit";
import { useCourseProgress } from "~/lib/use-course-progress";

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

/** What they have done, first: "You've passed 14 levels." */
function doneLine(done: number): string {
  return done > 0
    ? `You've passed ${done} ${done === 1 ? "level" : "levels"}. `
    : "";
}

export function PassWall({ level }: { level: Level }) {
  const entitlement = useEntitlement();
  const saved = useCourseProgress();
  const done = saved ? doneCount(saved) : 0;
  const ended = trackEnded(entitlement);
  const mock = level.kind === "mock";
  const surface = ended ? "ended" : mock ? "mock" : "level";
  React.useEffect(() => notePaywallSeen(surface), [surface]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pass-wall-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-paper text-ink"
    >
      <div className="flex min-h-full items-center justify-center p-4 sm:p-5">
        <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-3xl border border-line bg-surface px-5 py-7 text-center shadow-2xl sm:px-9 sm:py-10">
          <span className="flex size-14 items-center justify-center rounded-full bg-kenya-gold text-kenya-gold-foreground">
            <Icon icon={LockIcon} size={24} />
          </span>
          <div className="flex flex-col gap-3">
            <h1
              id="pass-wall-title"
              className="m-0 font-headline text-[clamp(30px,7vw,40px)] leading-[1.05] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic"
            >
              {ended ? (
                <>
                  Your {entitlement?.school_name ?? ""} pass <em>has ended</em>
                </>
              ) : mock ? (
                <>
                  Another mock test <em>needs a pass</em>
                </>
              ) : (
                <>
                  Level {level.n} <em>needs a pass</em>
                </>
              )}
            </h1>
            <p className="m-0 text-[15px] leading-relaxed text-pretty text-ink-3">
              {ended
                ? "Its progress stays saved, to look at. Renew it to play on, or go back to your own progress, where the free levels and one mock test are yours."
                : mock
                  ? `${doneLine(done)}Your free mock test is used. A pass gives you every mock test you want before the real one.`
                  : `${doneLine(done)}${unitOf(level).title} goes on with a pass, through your driving school or on your own.`}
            </p>
          </div>
          <div className="flex w-full flex-col gap-3">
            {ended ? (
              <>
                <Button asChild variant="rush" size="xl">
                  <Link to={passHref(level)}>Renew it</Link>
                </Button>
                <UseOwnProgress className="h-12 w-full rounded-full" />
              </>
            ) : (
              <PassOfferButton
                surface="board_wall"
                href={passHref(level)}
                legacy="wall"
              />
            )}
            {ended ? null : <PassCompare compact className="w-full" />}
            <Button asChild variant="quiet" className="self-center">
              <Link to={`${BOARD_PATH}/levels`} replace>
                Back to the levels
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
