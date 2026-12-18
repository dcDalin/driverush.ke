/**
 * A school's branches on one map (owner, 2026-11-29), above the branch list
 * on its public page. Leaflet and the OpenStreetMap tiles load only when the
 * map comes near the screen, so the page and every other page pay nothing
 * for it. The list below stays the full record: the map adds where each
 * branch is, with its directions link in each pin.
 */
import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import * as React from "react";

import type { MapBranch } from "./branch-map-leaflet";

const LeafletBranchMap = React.lazy(() => import("./branch-map-leaflet"));

/** Start loading a little before the map scrolls in. */
const NEAR = "300px";

export function BranchMap({
  school,
  branches,
}: {
  school: string;
  /** A school's own branches on DriveRush, or the ones it lists on its site. */
  branches: readonly {
    name: string;
    address: string | null;
    pin: { lat: number; lng: number } | null;
  }[];
}) {
  const pinned = React.useMemo(
    () =>
      branches.flatMap((b): MapBranch[] =>
        b.pin ? [{ name: b.name, address: b.address, pin: b.pin }] : [],
      ),
    [branches],
  );
  const box = React.useRef<HTMLDivElement>(null);
  const [near, setNear] = React.useState(false);

  React.useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: NEAR },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [near]);

  if (pinned.length === 0) return null;

  return (
    <div
      ref={box}
      className="not-prose relative my-5 aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-surface sm:aspect-[16/9]"
    >
      {near ? (
        <React.Suspense
          fallback={
            <LoadingPanel
              label="Loading the map"
              size="sm"
              className="h-full"
            />
          }
        >
          <LeafletBranchMap school={school} branches={pinned} />
        </React.Suspense>
      ) : null}
    </div>
  );
}
