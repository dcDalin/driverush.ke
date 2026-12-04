/**
 * Under the home page's course card, for a learner who has started: what
 * stands between them and keeping their progress, or what their account
 * gives them.
 *
 * Their pass or their school, in one quiet line; without a pass, the way
 * to the full course. Everyone here is signed in (owner, 2026-12-04:
 * accounts are required).
 */
import { Link } from "react-router";

import { Icon } from "~/components/brand/icon";
import {
  CheckIcon,
  ChevronRightIcon,
  StarIcon,
} from "~/components/brand/icons";
import { analytics } from "~/lib/analytics";
import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { paywallOn } from "~/lib/board/use-paywall";
import { theoryOn } from "~/lib/lesson/theory-flag";

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
});

const row =
  "flex min-h-16 items-center gap-3 rounded-lg border border-ink/25 bg-surface px-4 py-3 text-ink";

export function HomeAccount() {
  const session = useSession();
  const entitlement = useEntitlement();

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
  if (paywallOn()) {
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
