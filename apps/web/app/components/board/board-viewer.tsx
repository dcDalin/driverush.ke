/**
 * Client-only wrapper round the table. The scene (and with it three.js) is
 * pulled in with `React.lazy` after mount, so it never runs on the server and
 * only downloads once the learner has asked to drive. Until the board is
 * painted, the house traffic-light loader covers it.
 */
import type { BoardCarId } from "@workspace/board-core/cars";
import type { BoardChallenge } from "@workspace/board-core/challenges";
import { LoadingPanel } from "@workspace/ui/components/brand/traffic-loader";
import { Button } from "@workspace/ui/components/ui/button";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";

import type { ExtraCar } from "~/components/board/board-table";
import { analytics } from "~/lib/analytics";
import type { Seat } from "~/lib/board/joystick";
import {
  type Device,
  isWeakGpu,
  startRung,
  tierFor,
} from "~/lib/board/quality";
import type { BoardQuality } from "~/lib/board-store";
import { importWithRetry } from "~/lib/import-with-retry";

/**
 * The scene, with its stick and physics in it: a download that fails after a
 * deploy fails here, where the learner is told, and never leaves a board
 * with a dead joystick.
 */
const loadTable = () =>
  importWithRetry(() => import("~/components/board/board-table"));

/**
 * Try again, after the board failed to load. Online, the page is loaded
 * afresh: after a deploy the files this page asks for are gone (each build
 * names them anew), so asking for them again can never work, and a fresh page
 * asks for the new build's. Offline, it asks again in place, without leaving
 * the page.
 */
function loadAfresh(retry: () => void) {
  if (navigator.onLine === false) retry();
  else window.location.reload();
}

/**
 * The scene is a big download. On a weak connection it can fail part-way, or
 * a deploy can remove the files this page was built to ask for, and without
 * this the whole page would fall over. Here it says so and offers another go.
 */
class LoadGuard extends React.Component<
  { onRetry: () => void; onFail: () => void; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-paper px-6 text-center text-ink">
        <p className="m-0 max-w-sm text-[15px] leading-snug">
          The board did not finish loading. Check your connection and try again.
        </p>
        <Button variant="ink" onClick={this.props.onRetry}>
          Try again
        </Button>
      </div>
    );
  }
}

/**
 * What this device can do, read once from a throwaway drawing surface. `null`
 * when it can't draw the board at all.
 */
function probeDevice(): Device | null {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ??
      canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return null;
    const device: Device = {
      memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      cores: navigator.hardwareConcurrency,
    };
    try {
      device.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const name = info
        ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
      if (typeof name === "string") device.renderer = name;
    } catch {
      // A browser that won't say: judged on memory and cores alone.
    }
    // Hand the surface back at once; phones allow only a few at a time.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return device;
  } catch {
    return null;
  }
}

export function BoardViewer({
  challenge,
  driving,
  attempt,
  quality,
  seat,
  car,
  paint,
  extraCars,
  learning,
  focus,
  sweep,
  onUnsupported,
  onPainted,
  className,
}: {
  challenge: BoardChallenge | null;
  driving: boolean;
  attempt: number;
  quality: BoardQuality;
  /** The side of the table the learner stands at. */
  seat: Seat;
  /** The car the learner drives. */
  car: BoardCarId;
  /** Its paint, when it was picked from a line-up. */
  paint?: string;
  /** Cars standing on the table that nobody is driving. */
  extraCars?: readonly ExtraCar[];
  /** Learn mode: no task on the table. */
  learning?: boolean;
  /** Stopped by the examiner: keep the view on the car. */
  focus?: boolean;
  /** Open the attempt with a look at the finish. */
  sweep?: boolean;
  /** This device can't draw the board at all. */
  onUnsupported?: () => void;
  /** The board is drawn and on screen. */
  onPainted?: () => void;
  className?: string;
}) {
  const [state, setState] = React.useState<"boot" | "ok" | "none">("boot");
  const [device, setDevice] = React.useState<Device>({});
  const [painted, setPainted] = React.useState(false);
  // Sharp unless the device is plainly not up to it, or the learner says.
  const tier = React.useMemo(() => tierFor(quality, device), [quality, device]);
  // A phone that is only just up to it (`deviceClass` "mid") starts a step
  // down the ladder.
  const rung = React.useMemo(
    () => (state === "ok" ? startRung(quality, tier, device) : 0),
    [state, quality, tier, device],
  );
  // A failed download is asked for again from scratch: `lazy` remembers a
  // failure, so each go gets a new one.
  const [load, setLoad] = React.useState(() => ({
    n: 0,
    Table: React.lazy(loadTable),
  }));
  const BoardTable = load.Table;
  // When the viewer opened, for how long the learner waited for the board.
  const openedAt = React.useRef(0);
  const reported = React.useRef(false);

  React.useEffect(() => {
    openedAt.current = performance.now();
    const found = probeDevice();
    if (found) setDevice(found);
    setState(found ? "ok" : "none");
    if (!found) {
      analytics.boardLoadFailed({ reason: "no_webgl" });
      onUnsupported?.();
    }
    // Checked once, when the board opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loader = (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-paper">
      <LoadingPanel label="Loading the board" size="lg" />
    </div>
  );

  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      {state === "ok" && (
        <LoadGuard
          key={load.n}
          onFail={() => analytics.boardLoadFailed({ reason: "download", tier })}
          onRetry={() =>
            loadAfresh(() =>
              setLoad((was) => ({
                n: was.n + 1,
                Table: React.lazy(loadTable),
              })),
            )
          }
        >
          <React.Suspense fallback={loader}>
            <BoardTable
              challenge={challenge}
              driving={driving && painted}
              attempt={attempt}
              tier={tier}
              startRung={rung}
              seat={seat}
              car={car}
              paint={paint}
              extraCars={extraCars}
              learning={learning}
              focus={focus}
              sweep={sweep}
              onReady={() => {
                if (!reported.current) {
                  reported.current = true;
                  analytics.boardLoaded({
                    ms: Math.round(performance.now() - openedAt.current),
                    tier,
                    start_rung: rung,
                    weak_gpu: isWeakGpu(device.renderer),
                  });
                }
                setPainted(true);
                onPainted?.();
              }}
            />
          </React.Suspense>
        </LoadGuard>
      )}
      {state !== "none" && !painted && loader}
    </div>
  );
}
