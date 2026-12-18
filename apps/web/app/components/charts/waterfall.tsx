/**
 * Where the money goes (unit economics, owner 2026-12-10: "see where we
 * bleed"): from what the window's passes would bring at list price, each
 * leak taken off in turn, down to what DriveRush keeps. One row a step, a
 * bar floating where the running total stood, so the biggest leak is the
 * longest red bar. Plain CSS; a screen reader reads the rows as a list.
 */
import { cn } from "@workspace/ui/lib/utils";

export type WaterfallStep = {
  key: string;
  label: string;
  value: number;
  total?: boolean;
  meaning: string;
};

export function Waterfall({
  steps,
  format,
  className,
}: {
  steps: WaterfallStep[];
  format: (n: number) => string;
  className?: string;
}) {
  // Where each bar starts and ends on the running total.
  let running = 0;
  const bars = steps.map((s) => {
    if (s.total) {
      running = s.value;
      return { ...s, from: Math.min(0, s.value), to: Math.max(0, s.value) };
    }
    const before = running;
    running += s.value;
    return {
      ...s,
      from: Math.min(before, running),
      to: Math.max(before, running),
    };
  });
  const lo = Math.min(0, ...bars.map((b) => b.from));
  const hi = Math.max(1, ...bars.map((b) => b.to));
  const span = hi - lo;
  const top = steps[0]?.value ?? 0;
  return (
    <ol
      className={cn(
        "m-0 flex list-none flex-col gap-2.5 rounded-3xl border border-line bg-surface p-4 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-5",
        className,
      )}
    >
      {bars.map((b) => {
        const out = !b.total && b.value < 0;
        const share = top > 0 && out ? Math.abs(b.value) / top : null;
        return (
          <li
            key={b.key}
            className="grid grid-cols-1 gap-1 sm:grid-cols-[11rem_1fr_7.5rem] sm:items-center sm:gap-3"
          >
            <span className="flex items-baseline justify-between gap-2 sm:block">
              <span
                className={cn(
                  "text-[14px]",
                  b.total ? "font-semibold text-ink" : "text-ink-2",
                )}
              >
                {b.label}
              </span>
              <span className="font-money text-[14px] sm:hidden">
                {out ? "−" : ""}
                {format(Math.abs(b.value))}
              </span>
            </span>
            <span
              className="relative h-5 rounded-md bg-paper-2"
              title={b.meaning}
            >
              <span
                className={cn(
                  "absolute inset-y-0 rounded-md",
                  b.total
                    ? b.value >= 0
                      ? "bg-ink"
                      : "bg-danger"
                    : out
                      ? "bg-rush"
                      : "bg-kenya-green",
                )}
                style={{
                  left: `${((b.from - lo) / span) * 100}%`,
                  width: `${Math.max(0.5, ((b.to - b.from) / span) * 100)}%`,
                }}
              />
            </span>
            <span className="hidden text-right font-money text-[14px] sm:block">
              <span className={b.total ? "font-semibold" : undefined}>
                {out ? "−" : ""}
                {format(Math.abs(b.value))}
              </span>
              {share !== null && share >= 0.005 ? (
                <span className="block text-[12px] text-ink-3">
                  {Math.round(share * 100)}% of list
                </span>
              ) : null}
            </span>
            <span className="sr-only">{b.meaning}</span>
          </li>
        );
      })}
    </ol>
  );
}
