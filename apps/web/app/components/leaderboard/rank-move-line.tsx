/**
 * The end card's "You moved up to #12 this week" (owner, 2026-12-03), under
 * a drive's or a lesson's result. Kept light: for a signed-in learner only,
 * it sends the practice waiting on the phone, asks for their place on the
 * everyone board this week (`/api/me/leaderboard-rank`) and compares it
 * with the place this phone last saw (localStorage, per week). Nothing
 * shows the first time, on a new week, or when the place did not rise.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { TrophyIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { Link, useFetcher } from "react-router";

import { useSession } from "~/lib/auth/session";
import { movedUp, movedUpLine } from "~/lib/leaderboard/points";
import type { loader } from "~/routes/api/me.leaderboard-rank";

const KEY = "driverush:week-rank";
const RANK_PATH = "/api/me/leaderboard-rank";

type Seen = { week: string; rank: number };

function readSeen(): Seen | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const seen = JSON.parse(raw) as Partial<Seen>;
    return typeof seen.week === "string" && typeof seen.rank === "number"
      ? { week: seen.week, rank: seen.rank }
      : null;
  } catch {
    return null;
  }
}

function writeSeen(seen: Seen) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    // Private mode: no line next time, nothing else.
  }
}

export function RankMoveLine({ className }: { className?: string }) {
  const session = useSession();
  const signedIn = session.status === "signed-in";
  const rank = useFetcher<typeof loader>();
  const [line, setLine] = React.useState<{ rank: number } | null>(null);
  const asked = React.useRef(false);
  const { load } = rank;

  React.useEffect(() => {
    if (!signedIn || asked.current) return;
    asked.current = true;
    let cancelled = false;
    void (async () => {
      // The attempt's event is queued as the card opens: let it land, send it.
      await new Promise((resolve) => window.setTimeout(resolve, 600));
      try {
        const { flushEventsNow } =
          await import("~/lib/progress/events/flush-triggers");
        await flushEventsNow(4000);
      } catch {
        // Offline or no outbox: the rank is asked all the same.
      }
      if (!cancelled) void load(RANK_PATH);
    })();
    return () => {
      cancelled = true;
    };
  }, [signedIn, load]);

  const answer = rank.data;
  React.useEffect(() => {
    if (!answer || answer.rank === null) return;
    const before = readSeen();
    if (movedUp(before, answer)) setLine({ rank: answer.rank });
    writeSeen({ week: answer.week, rank: answer.rank });
  }, [answer]);

  if (!line) return null;
  return (
    <p
      role="status"
      className={cn(
        "dr-pop m-0 flex items-center justify-center gap-1.5 text-[14px] font-semibold text-ink",
        className,
      )}
    >
      <Icon icon={TrophyIcon} size={16} className="text-amber" />
      <Link to="/leaderboard" className="text-ink no-underline hover:underline">
        {movedUpLine(line.rank)}
      </Link>
    </p>
  );
}
