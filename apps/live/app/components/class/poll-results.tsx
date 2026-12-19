import type { Poll } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";

/**
 * A poll's answers as bars: how many chose each, the right one marked once
 * it is shown, and this learner's own choice.
 */
export function PollResults({
  poll,
  mine = null,
  showCorrect,
}: {
  poll: Poll;
  mine?: number | null;
  showCorrect: boolean;
}) {
  const total = poll.counts.reduce((a, b) => a + b, 0);
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Answers">
      {poll.options.map((option, i) => {
        const count = poll.counts[i] ?? 0;
        const share = total ? Math.round((count / total) * 100) : 0;
        const right = showCorrect && poll.correct === i;
        return (
          <li
            key={option}
            className={cn(
              "relative overflow-hidden rounded-xl border px-3 py-2",
              right ? "border-kenya-green" : "border-line",
            )}
          >
            <span
              className={cn(
                "absolute inset-y-0 left-0 transition-[width] duration-500",
                right ? "bg-kenya-green/20" : "bg-paper-3/70",
              )}
              style={{ width: `${share}%` }}
              aria-hidden
            />
            <span className="relative flex items-center gap-2 text-sm">
              {right ? (
                <Icon icon={CheckIcon} size={16} className="text-kenya-green" />
              ) : null}
              <span className="min-w-0 flex-1 font-medium text-ink">
                {option}
                {mine === i ? (
                  <span className="ml-1.5 text-xs font-normal text-ink-3">
                    (yours)
                  </span>
                ) : null}
              </span>
              <span className="text-ink-2 tabular-nums">
                {share}% · {count}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
