/**
 * Skeletons (owner, 2026-12-05): the placeholder for a part of a page whose
 * shape is known (a card, a list, a stat, a table, a few lines) while its
 * data streams in. Each is drawn the size of what replaces it, so nothing
 * jumps when it lands. Full-screen waits (the 3D board, a lesson, a game,
 * a map) keep the traffic light (`LoadingPanel`); a waiting button keeps
 * `Button isLoading`. Rule and examples: `docs/ui.md`.
 *
 * The pieces are hidden from screen readers; `SkeletonGroup` around them
 * says what is loading, once (`role="status"`, `aria-busy`).
 *
 * shadcn's Skeleton, in the house look: paper blocks that breathe
 * (`.dr-skeleton` in `app/motion.css`, opacity only, still under reduced
 * motion).
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      data-slot="skeleton"
      className={cn("dr-skeleton rounded-md bg-paper-2", className)}
      {...props}
    />
  );
}

/** Says once what is loading, around the skeleton pieces. */
function SkeletonGroup({
  label,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { label: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      data-slot="skeleton-group"
      className={className}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/**
 * A part drawn for real from typical stand-in figures while its own stream
 * in (owner, 2026-12-05): for a page of tables, charts and tiles whose
 * shape is fixed but too rich to draw twice. Its layout is the real one,
 * so nothing moves when the figures land; `.dr-ghost` (`app/motion.css`)
 * turns each run of text into a bar its own width and greys the rest. It
 * cannot be clicked or focused (`inert`), and says once what is loading.
 */
function SkeletonGhost({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    // The ghost's look needs a box of its own (`contents` would drop its
    // filter and pulse); the stand-in itself is hidden from screen readers.
    <SkeletonGroup label={label} className={cn("dr-ghost", className)}>
      <div aria-hidden inert className="contents">
        {children}
      </div>
    </SkeletonGroup>
  );
}

/** Lines of text; the last one shorter, as a paragraph ends. */
function SkeletonText({
  lines = 3,
  className,
  lineClassName,
}: {
  lines?: number;
  className?: string;
  lineClassName?: string;
}) {
  return (
    <div aria-hidden className={cn("grid gap-2", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className={cn(
            "h-3.5",
            i === lines - 1 && lines > 1 ? "w-3/5" : "w-full",
            lineClassName,
          )}
        />
      ))}
    </div>
  );
}

/** A card's frame (the house card: rounded, lined, on its lip) to fill. */
function SkeletonCard({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      aria-hidden
      data-slot="skeleton-card"
      className={cn(
        "grid gap-3 rounded-3xl border border-line bg-surface p-5 shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
    >
      {children ?? (
        <>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-2/5" />
          <SkeletonText lines={2} />
        </>
      )}
    </div>
  );
}

/** List rows: a square, a title and a line under it. */
function SkeletonRows({
  rows = 4,
  className,
  rowClassName,
}: {
  rows?: number;
  className?: string;
  rowClassName?: string;
}) {
  return (
    <div aria-hidden className={cn("grid gap-2.5", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className={cn(
            "flex items-center gap-3 rounded-2xl border border-line bg-surface px-3.5 py-3",
            rowClassName,
          )}
        >
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A stat tile: its label and its number. */
function SkeletonStat({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "grid gap-2 rounded-2xl border border-line bg-surface p-4",
        className,
      )}
    >
      <Skeleton className="h-3 w-20" />
      <Skeleton className="h-7 w-16" />
    </div>
  );
}

/** A table: a header row and its rows, `cols` across. */
function SkeletonTable({
  rows = 6,
  cols = 4,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  const grid = { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` };
  return (
    <div
      aria-hidden
      className={cn(
        "grid gap-0 overflow-hidden rounded-2xl border border-line bg-surface",
        className,
      )}
    >
      <div className="grid gap-4 border-b border-line px-4 py-3" style={grid}>
        {Array.from({ length: cols }, (_, c) => (
          <Skeleton key={c} className="h-3 w-3/5" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          className="grid gap-4 border-b border-line px-4 py-3.5 last:border-b-0"
          style={grid}
        >
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton
              key={c}
              className={cn("h-3.5", c === 0 ? "w-4/5" : "w-2/5")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export {
  Skeleton,
  SkeletonCard,
  SkeletonGhost,
  SkeletonGroup,
  SkeletonRows,
  SkeletonStat,
  SkeletonTable,
  SkeletonText,
};
