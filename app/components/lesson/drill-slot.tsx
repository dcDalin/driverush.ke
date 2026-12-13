/**
 * The drill card's place on an end card (`drill-card.tsx`), loaded in its
 * own chunk; until it lands an empty box of its height holds the place, so
 * nothing under it jumps.
 */
import * as React from "react";

import type { DrillLink } from "~/lib/lesson/theory-drills";

const DrillCard = React.lazy(() =>
  import("./drill-card").then((m) => ({ default: m.DrillCard })),
);

export function DrillSlot({
  drill,
  from,
  className,
}: {
  drill: DrillLink | null;
  from: string;
  className?: string;
}) {
  if (!drill) return null;
  return (
    <React.Suspense
      fallback={
        <div aria-hidden className={className} style={{ minHeight: 88 }} />
      }
    >
      <DrillCard drill={drill} from={from} className={className} />
    </React.Suspense>
  );
}
