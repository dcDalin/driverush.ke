import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

type TicketCardProps = Omit<React.ComponentProps<"article">, "title"> & {
  /** A small line at the top, e.g. "Pass № 01". */
  passLabel?: React.ReactNode;
  /** A tag at the top right, e.g. "A·01". */
  seat?: React.ReactNode;
  /** Title; pass <em>…</em> to italicize phrases inline (in rush). */
  title: React.ReactNode;
  /** Body copy. */
  description?: React.ReactNode;
  /**
   * The old ticket's barcode footer. The clean look (owner, 2026-12-03)
   * draws none; kept so posts that pass it still compile.
   */
  barcode?: boolean;
};

/**
 * A key fact set apart in a post: a small line (label and tag), a title
 * and a sentence, on a soft card standing on the paper lip.
 */
function TicketCard({
  className,
  passLabel,
  seat,
  title,
  description,
  barcode: _barcode,
  ...props
}: TicketCardProps) {
  return (
    <article
      data-slot="ticket-card"
      className={cn(
        "rounded-3xl border border-line bg-surface p-6 shadow-[0_3px_0_0_var(--color-paper-lip)] sm:p-7",
        className,
      )}
      {...props}
    >
      {(passLabel || seat) && (
        <div className="mb-4 flex items-center justify-between gap-3 text-[12px] font-semibold tracking-wider text-ink-3 uppercase">
          <span>{passLabel}</span>
          {seat && (
            <span className="rounded-full bg-paper-2 px-2.5 py-1 tracking-normal text-ink-2 normal-case">
              {seat}
            </span>
          )}
        </div>
      )}
      <h3 className="m-0 mb-3 font-display text-[24px] leading-tight font-semibold tracking-tight text-ink [&_em]:text-rush [&_em]:italic">
        {title}
      </h3>
      {description && (
        <p className="m-0 text-[15.5px] leading-relaxed text-ink-3">
          {description}
        </p>
      )}
    </article>
  );
}

export { TicketCard };
