/**
 * The learner's pass at a glance, at the top of the course map (owner,
 * 2026-12-05): days left in big type over a bar of what is left of its 60
 * days, green while there is time, amber from 14 days, red from 7 (with
 * Renew), and red once it has ended (view only on a school's track).
 * Without a pass it is a quiet line on the free levels and the way to one.
 *
 * Rules in `~/lib/pass/pass-status.ts`; the entitlement is read in the
 * browser (`useEntitlement()`), so until it answers the card keeps its
 * place with an empty shell of the same height.
 */
import "./learn.css";

import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  ArrowRightIcon,
  StarIcon,
  WarningIcon,
} from "~/components/brand/icons";
import { CountUp } from "~/components/motion/count-up";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { analytics } from "~/lib/analytics";
import { useEntitlement } from "~/lib/auth/entitlement";
import { stagger } from "~/lib/motion";
import {
  daysLeftLine,
  type PassStatus,
  passStatus,
  type PassTone,
} from "~/lib/pass/pass-status";
import { cn } from "~/lib/utils";

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
});

type Look = "good" | "warn" | "danger" | "plain";

const LOOK: Record<
  Look,
  { card: string; badge: string; figure: string; bar: string }
> = {
  good: {
    card: "border-success-line bg-success-soft",
    badge: "bg-success text-success-foreground",
    figure: "text-success-strong",
    bar: "bg-success",
  },
  warn: {
    card: "border-warning-line bg-warning-soft",
    badge: "bg-warning text-warning-foreground",
    figure: "text-warning-strong",
    bar: "bg-warning",
  },
  danger: {
    card: "border-danger-line bg-danger-soft",
    badge: "bg-danger text-danger-foreground",
    figure: "text-danger-strong",
    bar: "bg-danger",
  },
  plain: {
    card: "border-line bg-surface",
    badge: "bg-kenya-gold text-kenya-gold-foreground",
    figure: "text-ink",
    bar: "bg-rush",
  },
};

const TONE_LOOK: Record<PassTone, Look> = {
  good: "good",
  warn: "warn",
  urgent: "danger",
};

const SHELL =
  "relative grid gap-3 rounded-3xl border p-4 text-left shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5";

export function PassStatusCard({ className }: { className?: string }) {
  const entitlement = useEntitlement();
  if (!entitlement) {
    return (
      <div
        aria-hidden
        className={cn(SHELL, "min-h-[124px] border-line bg-surface", className)}
      />
    );
  }
  return (
    <PassStatusView status={passStatus(entitlement)} className={className} />
  );
}

/** The card for one status (its own part, so it can be shown in any state). */
export function PassStatusView({
  status,
  className,
}: {
  status: PassStatus;
  className?: string;
}) {
  const look: Look =
    status.kind === "running"
      ? TONE_LOOK[status.tone]
      : status.kind === "ended"
        ? "danger"
        : "plain";
  const l = LOOK[look];
  const whose =
    status.kind !== "none" && status.school
      ? `${status.school} pass`
      : "Your pass";
  const renew = status.kind === "ended" || look === "danger" || look === "warn";

  return (
    <section
      aria-label="Your pass"
      data-pass={status.kind}
      data-tone={look}
      style={stagger(0)}
      className={cn(SHELL, "dr-rise", l.card, className)}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 grid size-10 shrink-0 place-items-center rounded-full",
            l.badge,
            look === "danger" && "learn-ping",
          )}
        >
          <Icon icon={look === "danger" ? WarningIcon : StarIcon} size={19} />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="m-0 text-[12.5px] font-semibold tracking-wider text-ink-3 uppercase">
            {whose}
          </p>
          {status.kind === "running" ? (
            <>
              <p
                className={cn(
                  "m-0 font-display text-[28px] leading-none font-bold tabular-nums",
                  l.figure,
                )}
              >
                {status.lastDay ? (
                  daysLeftLine(status)
                ) : (
                  <>
                    <CountUp value={status.daysLeft} delay={250} />{" "}
                    {status.daysLeft === 1 ? "day" : "days"} left
                  </>
                )}
              </p>
              <p className="m-0 mt-1 text-[14px] leading-snug text-ink-2">
                {status.tone === "good"
                  ? `Full course until ${DATE.format(new Date(status.endsAt))}.`
                  : `Ends ${DATE.format(new Date(status.endsAt))}. Renew to keep every level open.`}
              </p>
            </>
          ) : status.kind === "ended" ? (
            <>
              <p
                className={cn(
                  "m-0 font-display text-[24px] leading-tight font-bold",
                  l.figure,
                )}
              >
                Ended {DATE.format(new Date(status.endsAt))}
              </p>
              <p className="m-0 mt-1 text-[14px] leading-snug text-ink-2">
                {status.otherRunning
                  ? "Another of your passes is running: switch to it, or renew this one."
                  : status.viewOnly
                    ? "This progress is view only. Renew to carry on."
                    : "You're back on the free levels. Renew to open them all."}
              </p>
            </>
          ) : (
            <>
              <p className="m-0 font-display text-[22px] leading-tight font-bold text-ink">
                Free levels
              </p>
              <p className="m-0 mt-1 text-[14px] leading-snug text-ink-2">
                A pass opens every level, lesson and mock test for 60 days.
              </p>
            </>
          )}
        </div>
      </div>

      {status.kind === "running" ? (
        <Progress
          value={status.share * 100}
          showTicks={false}
          aria-label={`${daysLeftLine(status)} of your pass`}
          className="learn-pass-bar h-2.5 bg-surface/80"
          indicatorClassName={l.bar}
        />
      ) : null}

      {renew || status.kind === "none" ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button
            asChild
            size="sm"
            variant={renew ? "rush" : "paper"}
            className="rounded-full"
          >
            <Link
              to="/pass"
              onClick={() =>
                analytics.passOfferClicked({
                  surface: "learn",
                  signed_in: true,
                })
              }
            >
              {renew ? "Renew" : "See what a pass opens"}
              <Icon icon={ArrowRightIcon} size={14} className="dr-arrow" />
            </Link>
          </Button>
          {status.kind === "ended" && status.otherRunning ? (
            <Button asChild variant="quiet" size="sm">
              <Link to="/account/schools">Switch pass</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
