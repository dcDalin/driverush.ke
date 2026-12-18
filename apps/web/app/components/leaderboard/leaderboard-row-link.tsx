/**
 * The home page's way to the leaderboards (owner, 2026-12-03): one quiet
 * row under the courses, for a learner who has begun. Points count once
 * they have an account, so a guest is told so.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  ChevronRightIcon,
  TrophyIcon,
} from "@workspace/ui/components/icons/icons";
import { Link } from "react-router";

import { useSession } from "~/lib/auth/session";

export function LeaderboardRowLink() {
  const session = useSession();
  return (
    <Link
      to="/leaderboard"
      prefetch="intent"
      className="flex min-h-16 raised items-center gap-3 rounded-lg border border-ink/25 bg-surface px-4 py-3 text-ink no-underline outline-none lip-tile hover:bg-paper-2 focus-visible:bg-paper-2"
    >
      <Icon icon={TrophyIcon} size={18} className="shrink-0 text-amber" />
      <span className="min-w-0 flex-1 text-[14px]">
        <strong className="block">Leaderboards</strong>
        <span className="text-ink-2">
          {session.status === "signed-in"
            ? "Who scored most this week, in Kenya and in your school."
            : "Who scored most this week. Sign in and your points count."}
        </span>
      </span>
      <Icon icon={ChevronRightIcon} size={18} className="shrink-0" />
    </Link>
  );
}
