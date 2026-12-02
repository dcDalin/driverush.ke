/**
 * The pieces the path's nodes and the columns' cards both draw: the corner
 * badge (a tick on a done stop, Play on the next one) and the stars.
 */
import { Icon } from "~/components/brand/icon";
import { CheckIcon, PlayIcon, StarIcon } from "~/components/brand/icons";
import { cn } from "~/lib/utils";

/** The tick on a done stop, or the wobbling Play on the next one. */
export function CornerBadge({
  done,
  next,
  className,
}: {
  done: boolean;
  next: boolean;
  className?: string;
}) {
  if (!done && !next) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "absolute grid size-7 place-items-center rounded-full border-2 border-surface",
        done
          ? "bg-state-done text-state-done-foreground"
          : "course-wobble bg-ink text-paper",
        className,
      )}
    >
      <Icon icon={done ? CheckIcon : PlayIcon} size={15} />
    </span>
  );
}

export function Stars({
  stars,
  size = 14,
  className,
}: {
  stars: number;
  size?: number;
  className?: string;
}) {
  if (stars <= 0) return null;
  return (
    <span
      className={cn("flex gap-0.5 text-kenya-gold", className)}
      role="img"
      aria-label={`${stars} of 3 stars`}
    >
      {[1, 2, 3].map((k) => (
        <Icon
          key={k}
          icon={StarIcon}
          size={size}
          className={k <= stars ? "" : "opacity-25"}
        />
      ))}
    </span>
  );
}
