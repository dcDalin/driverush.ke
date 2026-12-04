/**
 * One leaderboard's rows (owner, 2026-12-03): rank (a medal for the top
 * three), the name the learner shows ("Mark K."), their school and their
 * points; the learner's own row stands out. Used by `/leaderboard` and the
 * school overview's "Top of the class".
 */
import type { LeaderboardRow } from "~/database/leaderboards/queries";
import { formatPoints } from "~/lib/leaderboard/points";
import { cn } from "~/lib/utils";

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
}: {
  rows: LeaderboardRow[];
  /** A school's own board leaves the school out: it is the same on every row. */
  showSchool?: boolean;
  className?: string;
  /** The list's accessible name. */
  label: string;
}) {
  return (
    <ol aria-label={label} className={cn("m-0 list-none p-0", className)}>
      {rows.map((row, i) => (
        <li
          key={`${row.rank}:${row.name}:${i}`}
          aria-current={row.isMe ? "true" : undefined}
          className={cn(
            "flex min-h-14 items-center gap-3 border-t border-line px-3 py-2 first:border-t-0",
            row.isMe && "rounded-2xl border-transparent bg-rush-soft",
          )}
        >
          <RankBadge rank={row.rank} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold text-ink">
              {row.name}
              {row.isMe ? (
                <span className="ml-1.5 text-[12.5px] font-medium text-ink-3">
                  (you)
                </span>
              ) : null}
            </span>
            {showSchool ? (
              <span className="truncate text-[12.5px] text-ink-3">
                {row.school ?? "No school"}
              </span>
            ) : null}
          </span>
          <span className="shrink-0 text-right font-mono text-[14px] font-bold text-ink tabular-nums">
            {formatPoints(row.points)}
            <span className="sr-only"> points</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
