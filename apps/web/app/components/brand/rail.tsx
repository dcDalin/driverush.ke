import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

/**
 * Was the racing pinstripe at the top of a reading page. The clean look
 * (owner, 2026-12-03) has no rules between the header and the page, so it
 * is now only a little room under the floating header: kept so the pages
 * that place it still lay out the same.
 */
function Rail({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="presentation"
      aria-hidden
      data-slot="rail"
      className={cn("h-2 w-full", className)}
      {...props}
    />
  );
}

export { Rail };
