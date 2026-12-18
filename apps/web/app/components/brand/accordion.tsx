import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

/** Container for {@link AccordionItem}s — one bordered, stacked group. */
function Accordion({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="accordion"
      className={cn(
        "dr-accordion rounded-3xl border border-line bg-surface shadow-[0_3px_0_0_var(--color-paper-lip)]",
        className,
      )}
      {...props}
    />
  );
}

type AccordionItemProps = Omit<React.ComponentProps<"details">, "title"> & {
  /** Summary line — always visible. */
  summary: React.ReactNode;
};

/**
 * One expandable row. Built on native <details>/<summary>, so it works without
 * JS; open, its summary darkens a shade and the + turns to −.
 */
function AccordionItem({
  className,
  summary,
  children,
  ...props
}: AccordionItemProps) {
  return (
    <details
      data-slot="accordion-item"
      className={cn(
        "border-b border-line last:border-b-0",
        "[&[open]>summary]:bg-paper-2/60 [&[open]>summary]:after:content-['−']",
        className,
      )}
      {...props}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-[15.5px] font-semibold text-ink after:text-[22px] after:leading-none after:font-normal after:text-ink-3 after:content-['+'] [&::-webkit-details-marker]:hidden">
        {summary}
      </summary>
      <div className="border-t border-line/70 px-5 py-4 text-[15.5px] leading-relaxed text-ink-2">
        {children}
      </div>
    </details>
  );
}

export { Accordion, AccordionItem };
