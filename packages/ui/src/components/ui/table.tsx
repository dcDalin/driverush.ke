/**
 * shadcn's table, in the house look: hairline rows on the surface, a quiet
 * header, and a wrapper that scrolls sideways on its own when a table is
 * wider than a phone, so the page never does.
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      // A card, as every card is now (docs/ui.md "The look"): rounded, on
      // its paper lip.
      className="relative w-full overflow-x-auto rounded-3xl border border-line bg-surface px-2 shadow-[0_3px_0_0_var(--color-paper-lip)]"
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-[14px]", className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b [&_tr]:border-line", className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-line/70 transition-colors hover:bg-paper-2/60",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-11 px-3 text-left align-middle text-[12.5px] font-semibold whitespace-nowrap text-ink-3",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn("px-3 py-2.5 align-middle", className)}
      {...props}
    />
  );
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
