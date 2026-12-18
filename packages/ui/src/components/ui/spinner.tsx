/**
 * shadcn's Spinner (`ui/spinner`), drawn with our own SVG rather than an
 * icon pack (the house icons are our own): a quarter arc turning on a faint
 * ring, in the text's colour. Used inside a button while its action runs
 * (`Button isLoading`); a page or a section still waits with the
 * traffic-light loader (`TrafficLoader`).
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <svg
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      className={cn("size-4 shrink-0 animate-spin", className)}
      {...props}
    >
      <circle cx="12" cy="12" r="9" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" />
    </svg>
  );
}

export { Spinner };
