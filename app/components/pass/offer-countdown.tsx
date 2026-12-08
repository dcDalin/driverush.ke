/**
 * The launch offer's live countdown (owner, 2026-12-08): days, hours,
 * minutes and seconds in little tiles, each number rolling in as it
 * changes. On the offer banner (`tone="rush"`, white on the red) and on
 * /pass's own-pass card (`tone="soft"`). Under a day left the tiles beat.
 * A screen reader hears the time left in words, once, not every second.
 */
import "./offer-countdown.css";

import { countdownParts, countdownSpoken, useNow } from "~/lib/pass/countdown";
import { cn } from "~/lib/utils";

const TONES = {
  rush: "bg-white/15 text-white ring-1 ring-white/25",
  soft: "bg-rush-soft text-rush-deep ring-1 ring-rush/20",
} as const;

export function OfferCountdown({
  endsAt,
  tone = "rush",
  className,
}: {
  endsAt: string;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  const now = useNow();
  // The tiles' room, empty until the phone knows the time.
  if (now === null)
    return <span aria-hidden className={cn("inline-flex h-7", className)} />;
  const parts = countdownParts(endsAt, now);
  const units = [
    { value: parts.days, unit: "d", show: parts.days > 0 },
    { value: parts.hours, unit: "h", show: true },
    { value: parts.minutes, unit: "m", show: true },
    { value: parts.seconds, unit: "s", show: true },
  ].filter((u) => u.show);
  return (
    <span
      className={cn(
        "dr-countdown inline-flex items-center gap-1",
        parts.lastDay && "dr-countdown-last",
        className,
      )}
      data-offer-countdown
    >
      <span className="sr-only">Ends in {countdownSpoken(parts)}</span>
      {units.map(({ value, unit }) => (
        <span
          key={unit}
          aria-hidden
          className={cn(
            "dr-countdown-tile inline-flex h-7 min-w-9 items-baseline justify-center gap-px overflow-hidden rounded-lg px-1.5 pt-[5px] font-display text-[15px] leading-none font-bold tabular-nums",
            TONES[tone],
          )}
        >
          {/* A new key per value: the number rolls in when it changes. */}
          <span key={value} className="dr-countdown-roll inline-block">
            {unit === "d" ? value : String(value).padStart(2, "0")}
          </span>
          <span className="text-[11px] font-semibold opacity-75">{unit}</span>
        </span>
      ))}
    </span>
  );
}
