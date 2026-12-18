/**
 * The sign trainers and the theory drill without a pass (owner, 2026-12-03;
 * the drill 2026-12-13): 3 rounds a day in each (`~/lib/signs/limits`).
 *
 * - `RoundsLeftNote`, under the ready card: how many free rounds are left
 *   today, and the Pass chip for unlimited ones.
 * - `SignsLimitCard`, in place of the ready card once the day's rounds are
 *   played: what the learner did today, that tomorrow brings 3 more, what
 *   a pass opens (`PassCompare`) and the way to it, or inviting a friend
 *   (their pass earns days free). The sign pages, the
 *   chart and the other trainer stay a tap away: nothing else is locked.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ArrowRightIcon,
  CheckIcon,
  PlayIcon,
} from "@workspace/ui/components/icons/icons";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import { PassCompare } from "~/components/pass/compare";
import { PassOfferButton } from "~/components/pass/offer-card";
import { PassBadge } from "~/components/pass/pass-badge";
import { REWARD_DAYS } from "~/lib/invites/code";
import { FREE_SIGN_ROUNDS, type RoundsTrainer } from "~/lib/signs/limits";
import type { SignRounds } from "~/lib/signs/use-sign-rounds";

type Elsewhere = { to: string; name: string };

/** What each trainer practises, and what stays open once its rounds are played. */
const TRAINERS: Record<
  RoundsTrainer,
  { noun: string; other: Elsewhere; free: Elsewhere }
> = {
  pelican: {
    noun: "signs",
    other: { to: "/road-signs/3d", name: "Try the 3D signs" },
    free: { to: "/road-signs", name: "Read the sign pages, free" },
  },
  signs3d: {
    noun: "signs",
    other: { to: "/road-signs/pelican", name: "Try the Pelican chart" },
    free: { to: "/road-signs", name: "Read the sign pages, free" },
  },
  "theory-drill": {
    noun: "questions",
    other: { to: "/theory", name: "Go to the theory lessons" },
    free: { to: "/ntsa-test/questions", name: "Read the questions, free" },
  },
};

/** "2 of 3 free rounds left today", with the way to unlimited ones. */
export function RoundsLeftNote({
  gate,
  className,
}: {
  gate: SignRounds;
  className?: string;
}) {
  if (!gate.on || gate.limited) return null;
  return (
    <p
      data-rounds-left={gate.left}
      className={cn(
        "m-0 mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[13.5px] text-ink-3",
        className,
      )}
    >
      <span>
        {gate.left} of {FREE_SIGN_ROUNDS} free rounds left today
      </span>
      <Link
        to="/pass"
        aria-label="Unlimited rounds with a pass"
        className="inline-flex items-center gap-1.5 rounded-full font-semibold text-ink-2 no-underline outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-rush"
      >
        <PassBadge decorative />
        unlimited
      </Link>
    </p>
  );
}

export function SignsLimitCard({
  trainer,
  gate,
  known,
  total,
  savedRun,
  onResume,
}: {
  trainer: RoundsTrainer;
  gate: SignRounds;
  /** Signs (or questions) known in this trainer, of how many. */
  known: number;
  total: number;
  /** A run saved part-way: resuming it is not a new round. */
  savedRun?: { nextSign: number; total: number } | null;
  onResume?: () => void;
}) {
  const { noun, other, free } = TRAINERS[trainer];
  return (
    <section
      aria-labelledby="signs-limit-title"
      data-signs-limit
      className="mt-4 grid gap-5 rounded-3xl border border-line bg-surface p-5 text-center shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-7"
    >
      <div className="grid justify-items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-state-done text-state-done-foreground">
          <Icon icon={CheckIcon} size={22} />
        </span>
        <h2
          id="signs-limit-title"
          className="m-0 font-headline text-[clamp(28px,6vw,36px)] leading-[1.08] font-normal tracking-tight text-balance text-ink [&_em]:text-rush [&_em]:italic"
        >
          That&apos;s today&apos;s {gate.used} rounds <em>done</em>
        </h2>
        <p className="m-0 max-w-md text-[15px] leading-relaxed text-pretty text-ink-2">
          You know {known} of {total} {noun}. Tomorrow brings {FREE_SIGN_ROUNDS}{" "}
          more free rounds, from midnight. A pass gives you as many as you like,
          today.
        </p>
      </div>
      <PassCompare compact />
      <PassOfferButton surface="signs_limit" />
      {/* Or a friend's pass (owner, 2026-12-03): it earns days free. */}
      <p className="m-0 -mt-2 text-[14px] text-ink-2">
        Or{" "}
        <Button asChild variant="quiet-rush">
          <Link to="/account/invites">invite a friend</Link>
        </Button>
        : when they get a pass, you get {REWARD_DAYS} days free.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
        {savedRun && onResume ? (
          <Button type="button" variant="paper" size="sm" onClick={onResume}>
            <Icon icon={PlayIcon} size={14} />
            Finish your saved run ({savedRun.nextSign} of {savedRun.total})
          </Button>
        ) : null}
        <Button asChild variant="quiet">
          <Link to={other.to}>
            {other.name}
            <Icon icon={ArrowRightIcon} size={14} />
          </Link>
        </Button>
        <Button asChild variant="quiet">
          <Link to={free.to}>{free.name}</Link>
        </Button>
      </div>
    </section>
  );
}
