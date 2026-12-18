/**
 * Under the home page's course card, for a learner who has started: what
 * stands between them and keeping their progress, or what their account
 * gives them.
 *
 * Their pass or their school, in one quiet line; without a pass, the way
 * to the full course. Everyone here is signed in (owner, 2026-12-04:
 * accounts are required).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronRightIcon,
  StarIcon,
} from "@workspace/ui/components/icons/icons";
import { Link } from "react-router";

import { analytics } from "~/lib/analytics";
import { useEntitlement } from "~/lib/auth/entitlement";
import { useSession } from "~/lib/auth/session";
import { useMe } from "~/lib/auth/use-me";
import { kenyaDates } from "~/lib/kenya-dates";

const DATE = kenyaDates({
  day: "numeric",
  month: "short",
});

/** Its row's frame, shared with home's skeleton (`home-skeleton.tsx`). */
export const ACCOUNT_ROW =
  "flex min-h-16 items-center gap-3 rounded-lg border border-ink/25 bg-surface px-4 py-3 text-ink";

export function HomeAccount() {
  const session = useSession();
  const entitlement = useEntitlement();

  // Signed in, or (before the browser's session is read) behind the wall.
  const me = useMe();
  if (session.status === "signed-out" || !me || !entitlement) return null;

  if (entitlement.full_access && entitlement.pass_ends_at) {
    return (
      <p className={`${ACCOUNT_ROW} m-0 text-[14px]`}>
        <Icon icon={StarIcon} size={18} className="shrink-0 text-amber" />
        <span>
          Full course until{" "}
          <strong>{DATE.format(new Date(entitlement.pass_ends_at))}</strong>.
          Your progress is saved to your account.
        </span>
      </p>
    );
  }
  return (
    <Link
      to="/pass"
      onClick={() =>
        analytics.passOfferClicked({ surface: "home", signed_in: true })
      }
      className={`${ACCOUNT_ROW} raised no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:bg-paper-2`}
    >
      <Icon icon={StarIcon} size={18} className="shrink-0 text-amber" />
      <span className="min-w-0 flex-1 text-[14px]">
        <strong className="block">Get the full course</strong>
        <span className="text-ink-2">
          Every level, every mock test and every lesson, a month at a time.
        </span>
      </span>
      <Icon icon={ChevronRightIcon} size={18} className="shrink-0" />
    </Link>
  );
}
