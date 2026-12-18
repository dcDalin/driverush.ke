/**
 * An amount of money, set in the money font (owner, 2026-12-10: IBM Plex
 * Mono for every shilling in the app, `--font-money` in `app.css`). Give it
 * the amount already written ("KES 1,200", "−KES 400", "KES 12k") as
 * children, or `kes` to write it the house way (`money`, cents only when
 * there are some). It never breaks inside an amount.
 *
 *     <Money kes={plan.price_kes} />
 *     <Money>{kesShort(mrr)}</Money>
 *
 * Plain text that is not drawn (an aria-label, a title, a CSV, a chart's
 * own tooltip) keeps the plain formatters.
 */
import { money } from "@workspace/ui/lib/money";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

export function Money({
  kes,
  children,
  className,
}: {
  kes?: number;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      data-money
      className={cn("font-money tracking-tight whitespace-nowrap", className)}
    >
      {children ?? (kes === undefined ? null : money(kes))}
    </span>
  );
}

/**
 * A sentence written elsewhere (a list row, a lib's copy) with the amounts
 * in it set in the money font: "A month for KES 1,200, or ...".
 */
export function WithMoney({ children }: { children: string }) {
  const parts = children.split(/(K(?:ES|sh) [\d,]+(?:\.\d+)?k?)/);
  if (parts.length === 1) return <>{children}</>;
  return (
    <span>
      {parts.map((part, i) =>
        i % 2 === 1 ? <Money key={i}>{part}</Money> : part,
      )}
    </span>
  );
}
