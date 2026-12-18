/**
 * One leaderboard's rows (owner, 2026-12-03): rank (a medal for the top
 * three), the learner's @username linked to their profile (owner,
 * 2026-12-04), their school and their points; the learner's own row stands
 * out. A private learner is a lock and "m****", with no link. Staff and a
 * school's own people see full names too. Used by `/leaderboard` and the
 * school overview's "Top of the class".
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { LockIcon } from "@workspace/ui/components/icons/icons";
import { Skeleton, SkeletonGroup } from "@workspace/ui/components/ui/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { Link } from "react-router";

import type { LeaderboardRow } from "~/database/leaderboards/queries";
import { formatPoints } from "~/lib/leaderboard/points";

/** One row's frame, shared by the list and its skeleton. */
const ROW =
  "flex min-h-14 items-center gap-3 border-t border-line px-3 py-2 first:border-t-0";

const MEDALS: Record<number, { className: string; label: string }> = {
  1: {
    className: "bg-kenya-gold text-kenya-gold-foreground",
    label: "First",
  },
  2: { className: "bg-ink-3 text-surface", label: "Second" },
  3: { className: "bg-amber text-amber-foreground", label: "Third" },
};

/** The rank: a medal for 1 to 3, else the number. */
export function RankBadge({ rank }: { rank: number }) {
  const medal = MEDALS[rank];
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full font-mono text-[13.5px] font-bold tabular-nums",
        medal
          ? cn(medal.className, "shadow-[0_2px_0_0_var(--color-paper-lip)]")
          : "text-ink-3",
      )}
      aria-label={medal ? `${medal.label} place` : `Rank ${rank}`}
    >
      {rank}
    </span>
  );
}

export function LeaderboardList({
  rows,
  showSchool = true,
  className,
  label,
  unit = "points",
}: {
  rows: LeaderboardRow[];
  /** A school's own board leaves the school out: it is the same on every row. */
  showSchool?: boolean;
  className?: string;
  /** The list's accessible name. */
  label: string;
  /** What the numbers count: points, or minutes on the practice board. */
  unit?: "points" | "minutes";
}) {
  return (
    <ol aria-label={label} className={cn("m-0 list-none p-0", className)}>
      {rows.map((row, i) => (
        <li
          key={`${row.rank}:${row.username}:${i}`}
          aria-current={row.isMe ? "true" : undefined}
          className={cn(
            ROW,
            row.isMe && "rounded-2xl border-transparent bg-rush-soft",
          )}
        >
          <RankBadge rank={row.rank} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold text-ink">
              {row.masked ? (
                <>
                  <Icon
                    icon={LockIcon}
                    size={14}
                    className="shrink-0 text-ink-3"
                    aria-label="Private profile"
                  />
                  <span className="truncate">@{row.username}</span>
                </>
              ) : (
                <Link
                  to={`/${row.username}`}
                  prefetch="intent"
                  className="truncate text-ink no-underline hover:underline"
                >
                  @{row.username}
                </Link>
              )}
              {!row.masked && row.isPrivate ? (
                <Icon
                  icon={LockIcon}
                  size={13}
                  className="shrink-0 text-ink-3"
                  aria-label="Private profile"
                />
              ) : null}
              {row.isMe ? (
                <span className="text-[12.5px] font-medium text-ink-3">
                  (you)
                </span>
              ) : null}
            </span>
            {row.fullName ? (
              <span className="truncate text-[12.5px] text-ink-2">
                {row.fullName}
              </span>
            ) : null}
            {showSchool ? (
              <span className="truncate text-[12.5px] text-ink-3">
                {row.school ?? "No school"}
              </span>
            ) : null}
          </span>
          <span className="shrink-0 text-right font-mono text-[14px] font-bold text-ink tabular-nums">
            {formatPoints(row.points)}
            {unit === "minutes" ? (
              <span aria-hidden className="text-[12px] font-medium text-ink-3">
                {" "}
                min
              </span>
            ) : null}
            <span className="sr-only"> {unit}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The list before it lands: rows the height of the real ones (the rank's
 * circle, the @username, a second line when there is one, the points), so
 * nothing moves when it does.
 */
export function LeaderboardSkeleton({
  rows,
  secondLine = true,
  label = "Loading the leaderboard",
}: {
  rows: number;
  /** The school's name or a full name under the username. */
  secondLine?: boolean;
  label?: string;
}) {
  return (
    <SkeletonGroup label={label}>
      <ol aria-hidden className="m-0 list-none p-0">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className={ROW}>
            <Skeleton className="size-9 shrink-0 rounded-full bg-line" />
            <span className="flex min-w-0 flex-1 flex-col">
              {/* The lines' own heights: 15px and 12.5px type. */}
              <span className="flex h-[22.5px] items-center">
                <Skeleton
                  className="h-3.5 rounded-full bg-line"
                  style={{ width: `${40 + ((i * 37) % 30)}%` }}
                />
              </span>
              {secondLine ? (
                <span className="flex h-[18.75px] items-center">
                  <Skeleton
                    className="h-2.5 rounded-full bg-line"
                    style={{ width: `${25 + ((i * 23) % 25)}%` }}
                  />
                </span>
              ) : null}
            </span>
            <Skeleton className="h-3.5 w-10 shrink-0 rounded-full bg-line" />
          </li>
        ))}
      </ol>
    </SkeletonGroup>
  );
}
