/**
 * Free and with a pass, side by side (owner, 2026-12-03: show clearly what
 * is free and what the pass opens). The words come from the real counts
 * (`lib/pass/compare-rows.ts`): the board's units and levels, the theory
 * course (when it is on), the signs, and the plan's price when the page
 * knows it (`price`; a prerendered page never types one).
 *
 * Used by the walls (a locked level, a locked lesson), the signs' daily
 * limit card, home, and `/pass`.
 */
import { Icon } from "@workspace/ui/components/icons/icon";
import { CheckIcon, StarIcon } from "@workspace/ui/components/icons/icons";
import { WithMoney } from "@workspace/ui/components/ui/money";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import { passCompareRows } from "~/lib/pass/compare-rows";

export function PassCompare({
  price,
  months,
  compact = false,
  className,
}: {
  /** The plan's price as said ("KES 1,200"), when the page has it. */
  price?: string | null;
  /** The pass's calendar months (a month unless it says otherwise). */
  months?: number;
  /** Smaller type, stacked: inside a wall or a card. */
  compact?: boolean;
  className?: string;
}) {
  const { free, pass } = passCompareRows({ price, months });
  return (
    <div
      data-compare
      className={cn(
        "grid gap-3 text-left",
        !compact && "md:grid-cols-2 md:gap-4",
        className,
      )}
    >
      <Column
        title="Free"
        line="Yours with a free account"
        items={free}
        compact={compact}
      />
      <Column
        title="With a pass"
        line="Everything, for as long as the pass runs"
        items={pass}
        compact={compact}
        strong
      />
    </div>
  );
}

function Column({
  title,
  line,
  items,
  compact,
  strong = false,
}: {
  title: string;
  line: string;
  items: readonly string[];
  compact: boolean;
  strong?: boolean;
}) {
  const id = `${React.useId()}-compare-${strong ? "pass" : "free"}`;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "grid content-start rounded-3xl border bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]",
        compact ? "gap-2.5 p-4" : "gap-4 p-6",
        strong ? "border-kenya-gold" : "border-line",
      )}
    >
      <div className="grid gap-0.5">
        <h3
          id={id}
          className={cn(
            "m-0 flex items-center gap-2 font-display leading-tight font-bold text-ink",
            compact ? "text-[17px]" : "text-[22px]",
          )}
        >
          {strong ? (
            <Icon
              icon={StarIcon}
              size={compact ? 15 : 18}
              className="text-kenya-gold"
            />
          ) : null}
          {title}
        </h3>
        <p
          className={cn(
            "m-0 text-ink-3",
            compact ? "text-[12.5px]" : "text-[14.5px]",
          )}
        >
          {line}
        </p>
      </div>
      <ul
        className={cn(
          "m-0 grid list-none p-0",
          compact ? "gap-1.5" : "gap-2.5",
        )}
      >
        {items.map((item) => (
          <li
            key={item}
            className={cn(
              "flex items-start gap-2 leading-snug text-ink",
              compact ? "text-[13.5px]" : "text-[15.5px]",
            )}
          >
            <Icon
              icon={CheckIcon}
              size={compact ? 14 : 16}
              className={cn(
                "mt-0.5 shrink-0",
                strong ? "text-kenya-gold" : "text-success-strong",
              )}
            />
            <WithMoney>{item}</WithMoney>
          </li>
        ))}
      </ul>
    </section>
  );
}
