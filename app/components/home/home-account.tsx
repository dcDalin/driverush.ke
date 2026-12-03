/**
 * Under the home page's course card, for a learner who has started: what
 * stands between them and keeping their progress, or what their account
 * gives them.
 *
 *   a guest     "Keep your progress": a guest's progress lasts the visit
 *               (`GUEST_PROGRESS_KEPT`), and one button opens the sign-in
 *               sheet (Google first).
 *   signed in   their pass or their school, in one quiet line; with passes
 *               on sale and no pass, the way to the full course.
 *
 * Nothing for a first visit: nobody is asked for anything before they have
 * driven (`lead-with-the-product`).
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  CheckIcon,
  ChevronRightIcon,
  GoogleIcon,
  StarIcon,
} from "~/components/brand/icons";
import { Button } from "~/components/ui/button";
import { analytics } from "~/lib/analytics";
import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { googleEnabled } from "~/lib/auth/sign-in";
import { useSignInSheet } from "~/lib/auth/sign-in-sheet-store";
import { passesOn } from "~/lib/board/use-paywall";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { GUEST_PROGRESS_KEPT } from "~/lib/progress/guest-visit";

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
});

const row =
  "flex min-h-16 items-center gap-3 rounded-lg border border-ink/25 bg-surface px-4 py-3 text-ink";

/** "2 levels and 1 lesson", for what is saved on this phone. */
function savedCount(levels: number, lessons: number): string {
  const parts = [
    levels > 0 ? `${levels} ${levels === 1 ? "level" : "levels"}` : null,
    lessons > 0 ? `${lessons} ${lessons === 1 ? "lesson" : "lessons"}` : null,
  ].filter(Boolean);
  return parts.join(" and ");
}

export function HomeAccount({
  levelsDone,
  lessonsDone = 0,
}: {
  levelsDone: number;
  /** Theory lessons finished (with theory on). */
  lessonsDone?: number;
}) {
  const earned = levelsDone + lessonsDone;
  const session = useSession();
  const entitlement = useEntitlement();
  const show = useSignInSheet((s) => s.show);

  if (session.status === "signed-out" && earned > 0) {
    return (
      <div className={row}>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[15px] leading-tight font-bold tracking-tight">
            Keep your progress
          </span>
          <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-2">
            {GUEST_PROGRESS_KEPT ? (
              <>
                {savedCount(levelsDone, lessonsDone)}{" "}
                {earned === 1 ? "is" : "are"} saved on this phone only. Sign in
                and {earned === 1 ? "it follows" : "they follow"} you to any
                phone.
              </>
            ) : (
              <>
                {savedCount(levelsDone, lessonsDone)}{" "}
                {earned === 1 ? "is" : "are"} kept only while this tab is open.
                Sign in and {earned === 1 ? "it is saved" : "they are saved"},
                with your streak and mistakes, on any phone.
              </>
            )}
          </span>
        </span>
        <Button
          type="button"
          variant="paper"
          size="sm"
          className="shrink-0"
          onClick={() => show("save-progress")}
        >
          {googleEnabled() && <Icon icon={GoogleIcon} size={14} />}
          Save it
        </Button>
      </div>
    );
  }

  if (session.status !== "signed-in" || !entitlement) return null;

  if (entitlement.full_access && entitlement.pass_ends_at) {
    return (
      <p className={`${row} m-0 text-[14px]`}>
        <Icon icon={StarIcon} size={18} className="shrink-0 text-amber" />
        <span>
          Full course until{" "}
          <strong>{DATE.format(new Date(entitlement.pass_ends_at))}</strong>.
          Your progress is saved to your account.
        </span>
      </p>
    );
  }
  if (passesOn()) {
    return (
      <Link
        to="/pass"
        onClick={() =>
          analytics.passOfferClicked({ surface: "home", signed_in: true })
        }
        className={`${row} raised no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:bg-paper-2`}
      >
        <Icon icon={StarIcon} size={18} className="shrink-0 text-amber" />
        <span className="min-w-0 flex-1 text-[14px]">
          <strong className="block">Get the full course</strong>
          <span className="text-ink-2">
            {theoryOn()
              ? "Every level, every mock test and every lesson, for 60 days."
              : "Every level and every mock test, for 60 days."}
          </span>
        </span>
        <Icon icon={ChevronRightIcon} size={18} className="shrink-0" />
      </Link>
    );
  }
  return (
    <p className={`${row} m-0 text-[14px] text-ink-2`}>
      <Icon
        icon={CheckIcon}
        size={18}
        className="shrink-0 text-success-strong"
      />
      Your progress is saved to your account, on any phone you sign in on.
    </p>
  );
}
