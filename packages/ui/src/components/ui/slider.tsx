import { cn } from "@workspace/ui/lib/utils";
import { Slider as SliderPrimitive } from "radix-ui";
import * as React from "react";

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabel,
  valueText,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** The thumb's accessible name ("Speed in km/h"): the part a screen reader announces. */
  thumbLabel?: string;
  /**
   * What a value says aloud, with its unit ("44 metres"): without it a
   * screen reader reads the bare number.
   */
  valueText?: (value: number) => string;
}) {
  const _values = React.useMemo(
    () =>
      Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max],
    [value, defaultValue, min, max],
  );

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        // 44px tall: a thumb landing a little above or below the line
        // still takes hold of it.
        "relative flex min-h-11 w-full touch-none items-center select-none",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className={cn(
          "relative h-2.5 w-full grow overflow-hidden rounded-full bg-paper-2",
          // Tick gradient — matches the speedometer feel.
          "",
        )}
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="absolute h-full rounded-full bg-rush"
        />
      </SliderPrimitive.Track>
      {_values.map((_, i) => (
        <SliderPrimitive.Thumb
          key={i}
          data-slot="slider-thumb"
          aria-label={thumbLabel}
          aria-valuetext={
            valueText && _values[i] !== undefined
              ? valueText(_values[i])
              : undefined
          }
          className={cn(
            // A 20px dot to see, a 44px target for a thumb (the ring of
            // empty space around it, `before:`).
            "relative block size-6 rounded-full border-2 border-rush bg-surface shadow-[0_3px_0_0_var(--color-rush-lip)]",
            "before:absolute before:-inset-3 before:rounded-full before:content-['']",
            "transition-shadow duration-100 ease-snap outline-none",
            "focus-visible:ring-4 focus-visible:ring-rush/15",
            "disabled:pointer-events-none disabled:opacity-50",
          )}
        />
      ))}
    </SliderPrimitive.Root>
  );
}

export { Slider };
