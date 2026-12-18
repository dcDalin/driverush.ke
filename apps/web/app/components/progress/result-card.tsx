/**
 * The pieces of an end card that a theory lesson and a drive on the board
 * share (owner, 2026-12-03: the board scores "like the theory classes"):
 * the stars landing one by one, the line about the best, and the tiles of
 * numbers under them.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { StarIcon } from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";

import { LottieMoment } from "~/components/lesson/lottie-moment";

/** One number on an end card or a cover: a label over a big value. */
export function Stat({
  label,
  value,
  note,
  className,
}: {
  label: string;
  value: string;
  /** A small line under the value, such as the par time. */
  note?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-soft border border-line bg-surface px-2 py-3",
        className,
      )}
    >
      <dt className="text-[12px] font-bold tracking-wide text-ink-2 uppercase">
        {label}
      </dt>
      <dd className="m-0 mt-1 font-display text-[24px] leading-none font-semibold text-ink">
        {value}
      </dd>
      {note ? (
        <dd className="m-0 mt-1 text-[12px] leading-none font-semibold text-ink-3">
          {note}
        </dd>
      ) : null}
    </div>
  );
}

/**
 * The stars earned, landing one by one, each throwing sparks; a full three
 * answer the third with a crown of them (`scripts/build-celebrations.mjs`).
 * Warm them first (`warmMoment`), so they land the moment the card shows.
 */
export function ResultStars({
  stars,
  className,
  fallbackSize = "lg",
}: {
  stars: number;
  className?: string;
  fallbackSize?: "md" | "lg";
}) {
  const count = Math.max(0, Math.min(3, stars)) as 0 | 1 | 2 | 3;
  return (
    <LottieMoment
      name={`stars-${count}`}
      label={`${count} of 3 stars`}
      className={className}
      fallback={<StarRow stars={count} size={fallbackSize} />}
    />
  );
}

/** Three stars standing still: the best kept, or the stars before they land. */
export function StarRow({
  stars,
  size = "md",
  className,
}: {
  stars: number;
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-center",
        size === "lg" ? "absolute inset-0 gap-3" : "gap-2",
        className,
      )}
    >
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={cn(
            "grid place-items-center rounded-full",
            size === "lg" ? "size-16" : "size-12",
            n <= stars
              ? "bg-kenya-gold text-kenya-gold-foreground"
              : "bg-state-todo text-ink-2",
          )}
        >
          <Icon icon={StarIcon} size={size === "lg" ? 30 : 24} />
        </span>
      ))}
    </div>
  );
}

/**
 * A go at something done before: a new best is cheered; otherwise the best
 * is kept, said, and the way to beat it offered. Nothing on a first go.
 */
export function BestNote({
  score,
  bestBefore,
  keptStars = 0,
  className,
}: {
  /** This go's score, %. */
  score: number;
  /** The best before this go, %; none on a first go. */
  bestBefore?: number;
  /** The best stars, kept, when this go earned fewer. */
  keptStars?: number;
  className?: string;
}) {
  if (bestBefore === undefined) return null;
  if (score > bestBefore) {
    return (
      <p
        className={cn(
          "dr-pop m-0 rounded-full bg-success-soft px-3 py-1 text-[15px] font-semibold text-success-strong",
          className,
        )}
      >
        New best: {score}% (was {bestBefore}%)
      </p>
    );
  }
  return (
    <p className={cn("m-0 text-[15px] text-ink-2", className)}>
      Your best stays {bestBefore}%
      {keptStars > 0
        ? ` and ${keptStars} ${keptStars === 1 ? "star" : "stars"}`
        : ""}
      .{bestBefore < 100 ? " Have another go to beat it." : ""}
    </p>
  );
}
