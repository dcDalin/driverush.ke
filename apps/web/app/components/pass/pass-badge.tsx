/**
 * The one "Pass" chip (owner, 2026-12-03: the same everywhere): Kenya gold
 * with a lock, on a board level, a theory lesson or a sign trainer that a
 * pass opens. It is never the dashed "not reached yet" look, which means
 * something else (ahead of you, open with a "Skip ahead?"). "Free" is its
 * quiet twin, for what anyone can play.
 *
 * Only words to read: a link or row that carries one says "needs a pass"
 * in its own label too, so the chip is hidden from screen readers there
 * (`decorative`).
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { LockIcon } from "@workspace/ui/components/icons/icons";
import { Badge } from "@workspace/ui/components/ui/badge";
import { cn } from "@workspace/ui/lib/utils";

export function PassBadge({
  decorative = false,
  label = "Pass",
  className,
}: {
  /** The row's own label already says it needs a pass. */
  decorative?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <Badge
      aria-hidden={decorative || undefined}
      data-chip="pass"
      className={cn(
        "border-kenya-gold/70 bg-kenya-gold font-semibold text-kenya-gold-foreground",
        className,
      )}
    >
      <Icon icon={LockIcon} size={11} />
      {label}
      {decorative ? null : <span className="sr-only">: needs a pass</span>}
    </Badge>
  );
}

export function FreeBadge({
  decorative = false,
  className,
}: {
  decorative?: boolean;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      aria-hidden={decorative || undefined}
      data-chip="free"
      className={cn("font-semibold text-success-strong", className)}
    >
      Free
    </Badge>
  );
}
