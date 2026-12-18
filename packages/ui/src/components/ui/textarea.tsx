import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

/** Phones get 16px type, so iOS does not zoom the page on focus. */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-24 w-full resize-y rounded-soft border-2 border-input bg-surface px-3.5 py-2.5 text-[16px] font-medium text-ink sm:text-[14.5px]",
        "transition-[border-color,box-shadow] duration-150 ease-snap outline-none",
        "placeholder:font-normal placeholder:text-ink-4",
        "selection:bg-rush selection:text-white",
        "focus-visible:border-rush focus-visible:ring-4 focus-visible:ring-rush/15",
        "disabled:pointer-events-none disabled:opacity-50",
        "aria-invalid:border-rush aria-invalid:bg-[color-mix(in_oklab,var(--rush)_6%,var(--surface))] aria-invalid:ring-4 aria-invalid:ring-rush/15",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
