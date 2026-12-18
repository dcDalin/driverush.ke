/**
 * `/school/:schoolId/live`: the school's live classes (owner, 2026-12-18;
 * docs/live/economics.md). Classes the school's instructors teach live on
 * live.driverush.ke, paid for out of each pass: a school that wants them
 * switches them on, and DriveRush keeps its live percentage more of each
 * pass. The page says where they stand (on, waiting for the owner's yes,
 * paused, off), why they cannot be switched on yet (no bank live, the deal
 * not accepted, the deal at the ceiling), this week's and next week's
 * hours, and (owner) what they cost at the school's price. The owner
 * switches them in a modal over the page (`live/on`, `live/off`); once
 * on they stay on 7 days (owner, 2026-12-19), and the page says until
 * when, with Switch off shown but waiting. No loader: the frame read the
 * status (`useSchool().live`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  CalendarIcon,
  HistoryIcon,
  LearnerIcon,
  LiveIcon,
} from "@workspace/ui/components/icons/icons";
import {
  Alert,
  AlertBody,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/ui/alert";
import { Badge } from "@workspace/ui/components/ui/badge";
import { Button } from "@workspace/ui/components/ui/button";
import { Money } from "@workspace/ui/components/ui/money";
import { Link, Outlet } from "react-router";

import { kes } from "~/components/account/pass-offers";
import { PageHeader, Section, StatTile } from "~/components/console/shell";
import { requireUser } from "~/lib/auth/require.server";
import { hoursSaid } from "~/lib/live/allowance";
import {
  daySaid,
  keepsSaid,
  kenyaToday,
  momentSaid,
  percentSaid,
} from "~/lib/payments/deal";
import { schoolAction } from "~/lib/school/action.server";
import {
  blockSaid,
  learnerHoursSaid,
  LIVE_STATE_LABEL,
  liveLockedUntil,
  liveMoney,
  type LiveReason,
  type LiveState,
  liveStateOf,
  type LiveStatus,
  lockSaid,
  pausedSaid,
} from "~/lib/school/live";
import { schoolPath } from "~/lib/school/nav";
import { useSchool } from "~/lib/school/use-school";

import type { Route } from "./+types/live";

export function meta() {
  return [
    { title: "Live classes | DriveRush" },
    { name: "robots", content: "noindex" },
  ];
}

export async function action({ request, params }: Route.ActionArgs) {
  const context = await requireUser(request);
  return schoolAction(context, params.schoolId, request);
}

const STATE_BADGE: Record<LiveState, "green" | "amber" | "outline"> = {
  on: "green",
  waiting: "amber",
  paused: "amber",
  off: "outline",
};

export default function SchoolLive() {
  const d = useSchool();
  const s = d.live;
  const isOwner = d.role === "owner";
  const schoolPaused =
    d.school.status === "suspended" || d.school.status === "archived";
  const page = (to: string) => schoolPath(d.school.id, to);

  if (!s) {
    return (
      <>
        <PageHeader title="Live classes" />
        <Alert variant="warn">
          <AlertBody>
            <AlertTitle>Live classes could not be read</AlertTitle>
            <AlertDescription>
              Reload the page. If it keeps happening, tell DriveRush.
            </AlertDescription>
          </AlertBody>
        </Alert>
      </>
    );
  }

  const state = liveStateOf(s);
  const canSwitch = isOwner && !schoolPaused;
  const switchOn = canSwitch && state === "off" && !s.owner_blocked;
  const switchOff = canSwitch && (state === "on" || state === "paused");
  // Once on, 7 days before they may be switched off (never a switch-on
  // DriveRush made that waits for the owner's yes).
  const lockedUntil = liveLockedUntil(s);
  const block =
    state === "off" && s.owner_blocked
      ? blockSaid(s.owner_blocked, isOwner)
      : null;
  const pause =
    state === "paused" && s.paused ? pausedSaid(s.paused, isOwner) : null;

  return (
    <>
      <PageHeader
        title="Live classes"
        description="Classes your instructors teach live to your students, on the board, each week. DriveRush pays for the video out of a little more of each pass."
        actions={
          <>
            {state === "on" ? (
              <Button asChild size="sm" variant="rush">
                {/* Another site: a plain link, signed in on the way. */}
                <a href={`/auth/live?to=${encodeURIComponent("/")}`}>
                  <Icon icon={LiveIcon} size={16} />
                  Open live classes
                </a>
              </Button>
            ) : null}
            {switchOn ? (
              <Button asChild size="sm" variant="rush">
                <Link to={page("live/on")} preventScrollReset>
                  Switch on
                </Link>
              </Button>
            ) : null}
            {switchOff && lockedUntil ? (
              <Button
                type="button"
                size="sm"
                variant="paper"
                disabled
                title={lockSaid(lockedUntil)}
              >
                Switch off
              </Button>
            ) : switchOff ? (
              <Button asChild size="sm" variant="paper">
                <Link to={page("live/off")} preventScrollReset>
                  Switch off
                </Link>
              </Button>
            ) : null}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STATE_BADGE[state]} data-testid="live-state">
            {LIVE_STATE_LABEL[state]}
          </Badge>
          {s.live_since && state !== "off" ? (
            <span className="text-[13px] text-ink-3">
              Since {daySaid(s.live_since)}
            </span>
          ) : null}
        </div>
      </PageHeader>

      <div className="flex flex-col gap-10">
        <div className="flex flex-col gap-3">
          <StateNote
            state={state}
            status={s}
            isOwner={isOwner}
            reason={block ?? pause}
            page={page}
          />
          {lockedUntil ? (
            <p
              className="m-0 max-w-2xl text-[14px] text-ink-3"
              data-testid="live-locked"
            >
              {lockSaid(lockedUntil)}
            </p>
          ) : null}
        </div>

        {/* Waiting for the owner's yes, nothing runs yet: no hours to show.
            Switched off, the time already paid for, while there is some. */}
        {state === "on" ||
        state === "paused" ||
        (state === "off" && Number(s.class_hours_shown) > 0) ? (
          <Hours status={s} state={state} />
        ) : null}

        {isOwner ? <Cost status={s} state={state} /> : null}

        <Section title="How it works">
          <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-[14.5px] leading-relaxed text-ink-2">
            <li>
              Each week your school gets class time, paid for by the passes your
              students buy through you: the more they pay, the more time each
              student's pass buys.
            </li>
            <li>
              Time is counted per student: one student in a class for an hour is
              one learner-hour. A student who does not come uses none, so your
              hours go further.
            </li>
            <li>
              Switching on or off is a new agreement from that day, emailed to{" "}
              {isOwner ? "you" : "your school's owner"}. Each pass keeps what
              was agreed when it was bought.
            </li>
            <li>
              Once on, live classes stay on for 7 days before they can be
              switched off, so your students and instructors can count on them.
            </li>
            <li>
              Switched off, the class time already paid for stays until the
              passes that paid for it end.
            </li>
          </ul>
        </Section>
      </div>
      <Outlet />
    </>
  );
}

/** What the state means, and what to do about it. */
function StateNote({
  state,
  status: s,
  isOwner,
  reason,
  page,
}: {
  state: LiveState;
  status: LiveStatus;
  isOwner: boolean;
  reason: LiveReason | null;
  page: (to: string) => string;
}) {
  if (state === "waiting") {
    return (
      <Alert variant="warn" data-testid="live-waiting">
        <AlertBody>
          <AlertTitle>DriveRush switched on live classes for you</AlertTitle>
          <AlertDescription>
            {isOwner
              ? "They start once you accept your new agreement. Until you do, your school takes no new students. Rather not have them? Switch them off: your deal stays as you accepted it."
              : "They start once your school's owner accepts the new agreement."}
          </AlertDescription>
          {isOwner ? (
            <div className="mt-3">
              <Button asChild size="sm" variant="rush">
                <Link to={page("agreement")}>Read and accept</Link>
              </Button>
              <Button asChild size="sm" variant="paper" className="ml-2">
                <Link to={page("live/off")} preventScrollReset>
                  No thanks, switch them off
                </Link>
              </Button>
            </div>
          ) : null}
        </AlertBody>
      </Alert>
    );
  }
  if (reason) {
    return (
      <Alert variant="warn" data-testid="live-reason">
        <AlertBody>
          <AlertTitle>{reason.title}</AlertTitle>
          <AlertDescription>{reason.body}</AlertDescription>
          {reason.action ? (
            <div className="mt-3">
              <Button asChild size="sm" variant="paper">
                <Link to={page(reason.action.page)}>{reason.action.label}</Link>
              </Button>
            </div>
          ) : null}
        </AlertBody>
      </Alert>
    );
  }
  if (state === "on") {
    return (
      <p className="m-0 max-w-2xl text-[15px] leading-relaxed text-ink-2">
        Your students can join your live classes.{" "}
        {isOwner ? null : "Only your school's owner switches them off."}
      </p>
    );
  }
  return (
    <p className="m-0 max-w-2xl text-[15px] leading-relaxed text-ink-2">
      {isOwner
        ? "Switch them on and your students can join live classes each week."
        : s.blocked
          ? "Your school's owner can switch them on once this is sorted."
          : "Only your school's owner switches them on."}
    </p>
  );
}

/** This week's and next week's hours, and the first weeks. */
function Hours({ status: s, state }: { status: LiveStatus; state: LiveState }) {
  const today = kenyaToday();
  const firstMonth =
    state !== "off" && s.first_month_until && s.first_month_until > today
      ? s.first_month_until
      : null;
  const paidUntil =
    state === "off" && s.paid_until && s.paid_until > new Date().toISOString()
      ? s.paid_until
      : null;
  return (
    <Section
      title="Your hours"
      description={
        s.week_start
          ? `The week from Monday ${daySaid(s.week_start)}, counted in Nairobi time.`
          : undefined
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="This week"
          icon={HistoryIcon}
          value={hoursSaid(Number(s.class_hours_shown ?? 0))}
          note="Of class, if every active student comes."
          tone={Number(s.class_hours_shown) > 0 ? "good" : "neutral"}
        />
        <StatTile
          label="Next week, so far"
          icon={CalendarIcon}
          value={hoursSaid(Number(s.next_week_class_hours_shown ?? 0))}
          note="From the passes already running then."
        />
        <StatTile
          label="Active students"
          icon={LearnerIcon}
          value={String(s.active_students ?? 0)}
          note="With your pass running now."
        />
        <StatTile
          label="Left this week"
          icon={LiveIcon}
          value={learnerHoursSaid(Number(s.left_learner_hours ?? 0))}
          note="One student in class for an hour uses one."
        />
      </div>
      {firstMonth ? (
        <Alert variant="info">
          <AlertBody>
            <AlertTitle>Your first weeks</AlertTitle>
            <AlertDescription>
              Until {daySaid(firstMonth)}, passes your students bought before
              live classes started count as if they paid for them, so you have
              class time from the start.
            </AlertDescription>
          </AlertBody>
        </Alert>
      ) : null}
      {paidUntil ? (
        <p className="m-0 text-[14px] text-ink-3">
          Class time already paid for lasts until {momentSaid(paidUntil)}.
        </p>
      ) : null}
    </Section>
  );
}

/** What live classes come to at the owner's price (the owner only). */
function Cost({ status: s, state }: { status: LiveStatus; state: LiveState }) {
  const money = liveMoney(s);
  if (!money) {
    return (
      <Section title="What it costs you">
        <p className="m-0 text-[14.5px] text-ink-2">
          DriveRush keeps a little more of each pass to pay for live classes.
          Set your price on <strong>Passes</strong> to see what it comes to.
        </p>
      </Section>
    );
  }
  const has = state !== "off";
  return (
    <Section
      title={has ? "What it costs you" : "What it would cost you"}
      description="You set your price: you may raise it to make up the difference."
    >
      <div className="flex flex-col gap-2 rounded-3xl border border-line bg-surface p-5 text-[14.5px] leading-relaxed text-ink-2 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-6">
        <p className="m-0">
          {has ? (
            <>
              DriveRush keeps{" "}
              <strong className="text-ink">
                {keepsSaid(money.dealPercent, money.livePercent)}
              </strong>
              .
            </>
          ) : (
            <>
              Switched on, DriveRush keeps{" "}
              <strong className="text-ink">
                {keepsSaid(money.dealPercent, money.livePercent)}
              </strong>
              , instead of {percentSaid(money.dealPercent)}.
            </>
          )}
        </p>
        <p className="m-0">
          At your price, <Money>{kes(money.priceKes)}</Money>, live classes take{" "}
          <Money>{kes(money.liveCutKes)}</Money> of each pass: you earn{" "}
          <strong className="text-ink">
            <Money>{kes(money.schoolKesWith)}</Money>
          </strong>{" "}
          a pass{has ? "" : " with them"}, or{" "}
          <Money>{kes(money.schoolKesWithout)}</Money> without, less Paystack's
          fee.
        </p>
      </div>
    </Section>
  );
}
