import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

import { type ControlSizeName, useControlSize } from "./control-size";

/**
 * A field as tall as the buttons beside it (`control-size.tsx`). Phones get
 * 16px type at every size, so iOS does not zoom the page on focus.
 */
export const FIELD_SIZE: Record<ControlSizeName, string> = {
  sm: "h-9 px-3 text-[16px] sm:text-[13px]",
  default: "h-11 px-3.5 text-[16px] sm:text-[14.5px]",
  lg: "h-13 px-4 text-[16px]",
  xl: "h-14 px-4.5 text-[16px]",
};

function Input({
  className,
  type,
  fieldSize,
  ...props
}: React.ComponentProps<"input"> & {
  /** Its own size; left out, the size of its form (`ControlSize`). */
  fieldSize?: ControlSizeName;
}) {
  const size = useControlSize(fieldSize);
  return (
    <input
      type={type}
      data-slot="input"
      data-size={size}
      className={cn(
        // Flat (you type into it, you do not press it), with a firm 2px
        // edge; rush and a soft ring on focus.
        "flex w-full min-w-0 rounded-soft border-2 border-input bg-surface py-2 font-medium text-ink",
        FIELD_SIZE[size],
        "transition-[border-color,box-shadow] duration-150 ease-snap outline-none",
        // Text wider than the box (a long placeholder on a phone) ends in
        // an ellipsis instead of being cut mid-letter.
        "text-ellipsis placeholder:font-normal placeholder:text-ink-4",
        "selection:bg-rush selection:text-white",
        "focus-visible:border-rush focus-visible:ring-4 focus-visible:ring-rush/15",
        "disabled:pointer-events-none disabled:opacity-50",
        // Invalid state — react-hook-form / aria
        "aria-invalid:border-rush aria-invalid:bg-[color-mix(in_oklab,var(--rush)_6%,var(--surface))] aria-invalid:ring-4 aria-invalid:ring-rush/15",
        // File inputs need a different baseline
        "file:mr-3 file:border-0 file:bg-transparent file:text-[13px] file:font-semibold file:text-ink",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
