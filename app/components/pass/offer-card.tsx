/**
 * The one offer card a session (`lib/pass/offer.ts`): after the learner has
 * got something out of the course (the board's free road done, the free
 * theory chapters done, a third day in a row), on a calm page (home, the
 * course map), never over a task. It leads with what they did, says what
 * a pass opens next, and can always be put away ("Not now").
 *
 * A signed-in learner with a school's invite waiting sees that school's
 * offer first: Join goes to the school's checkout (`/pass?invite=`), as
 * the invite email and the account menu do.
 *
 * When no offer applies, a signed-in learner without a pass who has
 * practised may get the invite nudge as the session's card instead
 * (`pickCard`, owner 2026-12-03): "Invite a friend", to `/account/invites`.
 */
import * as React from "react";
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  ArrowRightIcon,
  CloseIcon,
  PeopleIcon,
  StarIcon,
} from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { analytics } from "~/lib/analytics";
import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { doneCount } from "~/lib/board/curriculum";
import { paywallOn } from "~/lib/board/use-paywall";
import { REWARD_DAYS } from "~/lib/invites/code";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { stopFree } from "~/lib/lesson/theory-paywall";
import { useTheoryProgress } from "~/lib/lesson/use-theory-progress";
import {
  claimOffer,
  type OfferMoment,
  pickCard,
  pickMoment,
  type SessionCard,
} from "~/lib/pass/offer";
import { noteOfferShown } from "~/lib/pass/offer-shown";
import { useSchoolInvite } from "~/lib/pass/use-school-invite";
import { usePracticeStreak } from "~/lib/practice-streak";
import { useFirstSyncDone } from "~/lib/progress/first-sync";
import { useCourseProgress } from "~/lib/use-course-progress";
import { cn } from "~/lib/utils";

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** The session's card for this learner now, once everything it needs is read. */
function useMoment(): { ready: boolean; card: SessionCard | null } {
  const session = useSession();
  const entitlement = useEntitlement();
  const board = useCourseProgress();
  const theory = useTheoryProgress();
  const streak = usePracticeStreak();
  // Signed in: once the account's progress is on this phone, so the one
  // decision is not made on a fresh phone's empty board.
  const synced = useFirstSyncDone(
    session.status === "signed-in" ? session.user.id : null,
  );
  const known =
    session.status === "signed-out" ||
    (session.status === "signed-in" && entitlement !== null && synced);
  const ready =
    paywallOn() &&
    session.status !== "off" &&
    known &&
    board !== null &&
    theory.ready;
  const signedIn = session.status === "signed-in";
  const card = React.useMemo(() => {
    if (!ready) return null;
    const full = Boolean(entitlement?.full_access);
    const moment = pickMoment({
      full,
      board,
      theory: theoryOn() ? { stops: theory.stops, free: stopFree } : null,
      streakDays: streak?.days ?? 0,
    });
    const practised =
      (board ? doneCount(board) > 0 : false) ||
      theory.stops.some((s) => s.kind === "lesson" && s.state === "done") ||
      (streak?.days ?? 0) > 0;
    return pickCard({
      moment,
      invitesOn: paywallOn(),
      signedIn,
      full,
      practised,
    });
  }, [ready, entitlement, board, theory.stops, streak?.days, signedIn]);
  return { ready, card };
}

export function OfferCard({ className }: { className?: string }) {
  const session = useSession();
  const { ready, card } = useMoment();
  const invite = useSchoolInvite();
  const [shown, setShown] = React.useState<OfferMoment | null>(null);
  const [nudge, setNudge] = React.useState(false);
  const decided = React.useRef(false);
  const signedIn = session.status === "signed-in";

  React.useEffect(() => {
    if (!ready || decided.current) return;
    decided.current = true;
    if (!card) return;
    const surface = card.kind === "offer" ? card.moment.surface : "invite";
    if (!claimOffer(sessionStore(), surface)) return;
    if (card.kind === "invite") {
      setNudge(true);
      noteOfferShown({ surface, signed_in: signedIn });
      return;
    }
    setShown(card.moment);
    noteOfferShown({
      surface,
      signed_in: signedIn,
      school: Boolean(invite),
    });
  }, [ready, card, signedIn, invite]);

  if (nudge)
    return (
      <InviteNudge
        className={className}
        onClose={() => setNudge(false)}
        signedIn={signedIn}
      />
    );
  if (!shown) return null;
  const titleId = "offer-card-title";
  return (
    <aside
      aria-labelledby={titleId}
      data-offer={shown.surface}
      className={cn(
        "dr-rise relative grid gap-3 rounded-3xl border border-kenya-gold bg-surface p-5 pr-12 shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Not now"
        onClick={() => setShown(null)}
        className="absolute top-2 right-2 rounded-full text-ink-3"
      >
        <Icon icon={CloseIcon} size={18} />
      </Button>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-kenya-gold text-kenya-gold-foreground">
          <Icon icon={StarIcon} size={17} />
        </span>
        <div className="grid gap-1">
          <h2
            id={titleId}
            className="m-0 font-display text-[17px] leading-snug font-bold text-ink"
          >
            {shown.title}
          </h2>
          <p className="m-0 text-[14.5px] leading-snug text-ink-2">
            {invite
              ? `${shown.next}. ${invite.school} invited you: their pass opens all of it.`
              : `${shown.next}, with a pass.`}
          </p>
        </div>
      </div>
      <Button
        asChild
        variant="rush"
        className="justify-self-start rounded-full"
      >
        <Link
          to={invite ? `/pass?invite=${invite.id}` : "/pass"}
          onClick={() =>
            analytics.offerClicked({
              surface: shown.surface,
              signed_in: signedIn,
              school: Boolean(invite),
            })
          }
        >
          {invite ? `Join ${invite.school}` : "See what a pass opens"}
          <Icon icon={ArrowRightIcon} size={15} />
        </Link>
      </Button>
    </aside>
  );
}

/**
 * The invite nudge (owner, 2026-12-03): the session's card for a learner
 * without a pass when no offer applies. One line on the reward and the way
 * to their link.
 */
function InviteNudge({
  className,
  onClose,
  signedIn,
}: {
  className?: string;
  onClose: () => void;
  signedIn: boolean;
}) {
  const titleId = "invite-nudge-title";
  return (
    <aside
      aria-labelledby={titleId}
      data-offer="invite"
      className={cn(
        "dr-rise relative grid gap-3 rounded-3xl border border-line bg-surface p-5 pr-12 shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Not now"
        onClick={onClose}
        className="absolute top-2 right-2 rounded-full text-ink-3"
      >
        <Icon icon={CloseIcon} size={18} />
      </Button>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-state-now text-state-now-foreground">
          <Icon icon={PeopleIcon} size={17} />
        </span>
        <div className="grid gap-1">
          <h2
            id={titleId}
            className="m-0 font-display text-[17px] leading-snug font-bold text-ink"
          >
            Learning with a friend?
          </h2>
          <p className="m-0 text-[14.5px] leading-snug text-ink-2">
            Send them your link. When they get a pass, you get {REWARD_DAYS}{" "}
            days of the full course free.
          </p>
        </div>
      </div>
      <Button
        asChild
        variant="paper"
        className="justify-self-start rounded-full"
      >
        <Link
          to="/account/invites"
          onClick={() =>
            analytics.offerClicked({ surface: "invite", signed_in: signedIn })
          }
        >
          Invite friends
          <Icon icon={ArrowRightIcon} size={15} />
        </Link>
      </Button>
    </aside>
  );
}

/**
 * A wall's way to a pass: the learner's school first when one has invited
 * them (Join, to that school's checkout), otherwise "Get a pass". Says
 * `offer_shown` once as it appears, and `offer_clicked` (with the older
 * `pass_offer_clicked`) when taken.
 */
export function PassOfferButton({
  surface,
  href = "/pass",
  label = "Get a pass",
  legacy,
  className,
}: {
  surface: "board_wall" | "lesson_wall" | "signs_limit";
  /** Where the learner's own pass is bought, coming back here. */
  href?: string;
  label?: string;
  /** The older `pass_offer_clicked` surface, kept for its dashboard. */
  legacy?: "wall" | "lesson_wall";
  className?: string;
}) {
  const session = useSession();
  const invite = useSchoolInvite();
  const signedIn = session.status === "signed-in";
  const shown = React.useRef(false);
  React.useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    noteOfferShown({ surface, signed_in: signedIn });
  }, [surface, signedIn]);
  const school = Boolean(invite);
  return (
    <div className={cn("grid w-full gap-2", className)}>
      <Button asChild variant="rush" size="xl">
        <Link
          to={invite ? `/pass?invite=${invite.id}` : href}
          onClick={() => {
            analytics.offerClicked({ surface, signed_in: signedIn, school });
            if (legacy)
              analytics.passOfferClicked({
                surface: legacy,
                signed_in: signedIn,
              });
          }}
        >
          <span className="min-w-0 truncate">
            {invite ? `Join ${invite.school}` : label}
          </span>
          <Icon icon={ArrowRightIcon} size={16} className="shrink-0" />
        </Link>
      </Button>
      {invite ? (
        <Button asChild variant="quiet" className="justify-self-center">
          <Link
            to={href}
            onClick={() =>
              analytics.offerClicked({ surface, signed_in: signedIn })
            }
          >
            Or a pass of your own
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
