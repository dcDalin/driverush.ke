/**
 * A chapter's plate: the badge a road test passed earns, drawn like a
 * Kenyan number plate (yellow, black letters, a thick edge). Not a real
 * registration: "DR" and the chapter's number.
 */
import { cn } from "@workspace/ui/lib/utils";

export function ChapterPlate({
  n,
  size = "md",
  dim = false,
  className,
}: {
  n: number;
  size?: "sm" | "md" | "lg";
  /** Not earned yet: an outline only. */
  dim?: boolean;
  className?: string;
}) {
  const label = `DR ${String(n).padStart(2, "0")}`;
  return (
    <span
      role="img"
      aria-label={
        dim ? `Chapter ${n} plate, not earned yet` : `Chapter ${n} plate`
      }
      className={cn(
        "inline-flex items-center justify-center rounded-[6px] border-[3px] font-display font-bold tracking-[0.12em]",
        dim
          ? "border-dashed border-line bg-transparent text-ink-3"
          : "border-ink bg-kenya-gold text-kenya-gold-foreground shadow-xs",
        size === "sm" && "h-7 px-2 text-[13px]",
        size === "md" && "h-10 px-3 text-[18px]",
        size === "lg" && "h-16 px-5 text-[30px]",
        className,
      )}
    >
      {label}
    </span>
  );
}
