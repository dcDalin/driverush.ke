/**
 * The hidden canvas that takes the fleet's car pictures (`~/lib/board/car-stills`):
 * one board car at a time, out of sight, in the board's own light. Once the
 * car says it wears its paint (`onShown`), a few frames later it is
 * photographed and the next car goes on. Loaded lazily: all of three is in
 * here, and only a page that wants a picture loads it.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { sizeOf } from "@workspace/board-core/cars";
import * as React from "react";

import SponsorCarCanvas, {
  type CarView,
} from "~/components/board/sponsor-car-canvas";
import { finishStill, useStillQueue } from "~/lib/board/car-stills";

/** The picture's size in CSS pixels (drawn at the screen's density, up to 2x). */
const STILL_WIDTH = 480;
const STILL_HEIGHT = 300;

/** From the front and a little to one side: the bonnet, a side, the roof board. */
const VIEW: CarView = { heading: 132, tilt: 16, dist: 5.6 };

/** A car that has not shown itself by then is taken as it is. */
const PATIENCE_MS = 20_000;

/** Waits a few frames after the car is shown, then takes the picture. */
function Shutter({
  armed,
  onShot,
}: {
  armed: boolean;
  onShot: (src: string | null) => void;
}) {
  const gl = useThree((s) => s.gl);
  const frames = React.useRef(0);
  const done = React.useRef(false);
  React.useEffect(() => {
    frames.current = 0;
    done.current = false;
  }, [armed]);
  useFrame(() => {
    if (!armed || done.current) return;
    frames.current += 1;
    // The paint is on the GPU a frame after it shows; three frames is safe.
    if (frames.current < 3) return;
    done.current = true;
    try {
      onShot(gl.domElement.toDataURL("image/webp", 0.86));
    } catch {
      onShot(null);
    }
  });
  return null;
}

export default function CarStillStudio() {
  const next = useStillQueue();
  // Which look the car said it wears: the picture waits for the one wanted.
  const [shownKey, setShownKey] = React.useState<string | null>(null);
  const key = next?.key ?? null;
  React.useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => finishStill(key, null), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [key]);
  if (!next) return null;
  const { job } = next;
  const view = {
    ...VIEW,
    dist: VIEW.dist * Math.max(1, sizeOf(job.car).length / 4.3),
  };
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed top-0 -left-[10000px] opacity-0"
      style={{ width: STILL_WIDTH, height: STILL_HEIGHT }}
    >
      <SponsorCarCanvas
        car={job.car}
        wrapUrl={job.wrap}
        base={job.base}
        topBoard={job.roof}
        view={view}
        bare
        photo
        zoom={false}
        onShown={() => setShownKey(next.key)}
      >
        <Shutter
          armed={shownKey === next.key}
          onShot={(src) => finishStill(next.key, src)}
        />
      </SponsorCarCanvas>
    </div>
  );
}
