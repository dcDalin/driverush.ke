/**
 * A number that counts up from 0 to `value` as it arrives (`.dr-count` in
 * `app/motion.css`): pure CSS, so nothing re-renders while it runs, and
 * reduced motion shows the value at once. The number itself is in the
 * markup (visually hidden) for screen readers and copying; the counter
 * drawn over it is hidden from them.
 *
 *     <CountUp value={67} suffix="%" delay={300} />
 */
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

export function CountUp({
  value,
  suffix = "",
  delay,
  duration,
  className,
}: {
  value: number;
  suffix?: string;
  /** Before it starts, in ms (200 by default). */
  delay?: number;
  /** How long it counts, in ms (1100 by default). */
  duration?: number;
  className?: string;
}) {
  const style = {
    "--dr-to": Math.round(value),
    ...(delay !== undefined ? { "--dr-count-delay": `${delay}ms` } : {}),
    ...(duration !== undefined ? { "--dr-count-ms": `${duration}ms` } : {}),
  } as React.CSSProperties;
  return (
    <span
      data-suffix={suffix}
      style={style}
      className={cn("dr-count tabular-nums", className)}
    >
      <span className="sr-only">
        {Math.round(value)}
        {suffix}
      </span>
    </span>
  );
}
