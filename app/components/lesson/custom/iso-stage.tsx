/**
 * The theory scenes' stage: a piece of road seen from above and to one
 * side (`app/lib/lesson/iso.ts`), standing on a slab like a piece of the
 * Model Town Board on its table.
 *
 * A scene keeps drawing on the flat, in its own units, as it did from
 * straight above: `<IsoStage>` turns the flat into the picture. Inside it:
 *
 *  - ground (roads, lines, grass) is drawn as plain SVG;
 *  - `<Block>` raises a part of the ground (a pavement, a kerb, an island)
 *    and shows the sides of it that face you;
 *  - `<Stand x y>` stands anything up at a spot: a vehicle, a person, a
 *    tree, a sign (`<Vehicle>`, `<Thing>`, `<Sign>` do it themselves);
 *  - what is drawn later is drawn in front, so a scene draws the far side
 *    of the road first (`depthOf` sorts a list).
 *
 * A thing moved by `useTracks` sits in a `<g>` the track moves on the
 * flat; a vehicle's picture is swapped as it turns (`turns`).
 */
import "./scenes.css";

import * as React from "react";
import { useLocation } from "react-router";

import {
  TrafficLoader,
  TrafficLoaderStatus,
} from "~/components/brand/traffic-loader";
import {
  boundsOf,
  type Camera,
  camera,
  frameOf,
  FRAMES,
  round,
  slabSides,
} from "~/lib/lesson/iso";
import { cn } from "~/lib/utils";

import { GROUND } from "./ground.gen";
import { ISO, type IsoName } from "./iso-sprites.gen";
import { GroundDefs } from "./street-art";
import {
  InsideUpright,
  type Three,
  UprightContext,
  UprightStore,
  useUpright,
} from "./uprights";
import type { Track } from "./use-tracks";

const CameraContext = React.createContext<Camera>(camera(0));

/** The camera of the stage this is drawn on. */
export function useCamera() {
  return React.useContext(CameraContext);
}

/** Gives what is inside the camera turned `yaw`, for a drawing that is not a stage (the course road). */
export function CameraProvider({
  yaw = 0,
  children,
}: {
  yaw?: number;
  children: React.ReactNode;
}) {
  const cam = React.useMemo(() => camera(yaw), [yaw]);
  return (
    <CameraContext.Provider value={cam}>{children}</CameraContext.Provider>
  );
}

/** The board's edge, as the slab's sides show it. */
const SLAB = { top: "#3a3f3a", edge: "#20231f" };

export function IsoStage({
  width,
  height,
  yaw = 0,
  slab = 9,
  top = 30,
  crop,
  label,
  className,
  slice = false,
  trim,
  exact = false,
  wet = false,
  onSettled,
  children,
}: {
  /** The flat, in the scene's units. */
  width: number;
  height: number;
  /** Degrees the flat is turned in the picture. */
  yaw?: number;
  /** How thick the slab looks, in the picture's units. */
  slab?: number;
  /** Room above the far edge for things standing on it. */
  top?: number;
  /** Show only this part of the picture (its own units), not the whole slab. */
  crop?: { x: number; y: number; w: number; h: number };
  /** What the picture shows, for a screen reader. */
  label: string;
  className?: string;
  /** Fill its box, cutting off what does not fit (a cover). */
  slice?: boolean;
  /**
   * On a phone, how far into the slab's empty left and right tips the
   * picture is cut (0 keeps the whole slab; 1 cuts to the next corner).
   * A cropped or sliced stage is never cut. A scene that lays its own HTML
   * over the picture passes 0 and wraps both in `phoneTrim` instead.
   */
  trim?: number;
  /**
   * The 3D picture lies on the drawing to the pixel (no perspective): for
   * a scene that lays HTML over places in the picture.
   */
  exact?: boolean;
  /** The road is wet: in 3D it shines. */
  wet?: boolean;
  /**
   * Told when the picture is final: the 3D is up, or it will not come
   * (no 3D on this device, it failed, or it took too long and the drawing
   * stays). A timing task starts its clock only then, so the picture
   * never changes under the learner mid-task (`useStageSettled` inside).
   */
  onSettled?: (settled: boolean) => void;
  children: React.ReactNode;
}) {
  const cam = React.useMemo(() => camera(yaw), [yaw]);
  const box = crop ?? boundsOf(cam, width, height, { top, slab: slab + 6 });
  const cut =
    crop || slice ? null : phoneTrim({ width, height, yaw, top, slab, trim });
  const sides = slabSides(cam, width, height, slab);
  const view = [box.x, box.y, box.w, box.h].map((n) => round(n, 2)).join(" ");
  const [store] = React.useState(() => new UprightStore());
  const svgRef = React.useRef<SVGSVGElement>(null);
  const groundRef = React.useRef<SVGGElement>(null);
  const [live, setLive] = React.useState(false);
  const [waiting, setWaiting] = React.useState(false);
  const [settled, setSettled] = React.useState(false);
  const told = React.useRef(onSettled);
  React.useLayoutEffect(() => {
    told.current = onSettled;
  });
  React.useEffect(() => {
    told.current?.(settled);
  }, [settled]);

  const svg = (
    <svg
      ref={svgRef}
      viewBox={view}
      preserveAspectRatio={slice ? "xMidYMid slice" : undefined}
      className={cn(
        "block h-auto w-full transition-opacity duration-300",
        slice && cut?.className,
        slice && className,
      )}
      // The 3D picture is on top: the drawing stays, still moving, under it.
      style={{
        ...(slice ? cut?.style : null),
        opacity: live ? 0 : 1,
        filter: waiting ? "saturate(0.75) brightness(0.88)" : undefined,
        // The 3D fades in over it first, then the drawing goes: a crossfade.
        transition: live
          ? "opacity 200ms ease 450ms, filter 300ms ease"
          : "opacity 300ms ease, filter 300ms ease",
      }}
      role="img"
      aria-label={label}
      data-yaw={yaw}
    >
      <GroundDefs />
      <defs>
        <filter id="iso-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      {/* the slab's shadow on the table, then its sides */}
      {crop ? null : (
        <g filter="url(#iso-soft)" opacity="0.35" data-slab="">
          {sides.map((side, i) => (
            <polygon
              key={i}
              points={side.points}
              fill="#000"
              transform={`translate(4 ${slab * 0.8})`}
            />
          ))}
        </g>
      )}
      {sides.map((side, i) => (
        <polygon
          key={i}
          data-slab=""
          points={side.points}
          fill={SLAB.top}
          style={{ filter: `brightness(${0.55 + side.light})` }}
          stroke={SLAB.edge}
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
      ))}
      <CameraContext.Provider value={cam}>
        <UprightContext.Provider value={slice ? null : store}>
          <SettledContext.Provider value={slice || settled}>
            <g ref={groundRef} transform={cam.ground} data-ground="">
              {children}
            </g>
          </SettledContext.Provider>
        </UprightContext.Provider>
      </CameraContext.Provider>
    </svg>
  );
  // A cover (sliced to fill its box) stays a drawing.
  if (slice) return svg;
  return (
    <div
      className={cn("relative", cut?.className, className)}
      style={cut?.style}
    >
      {svg}
      <Stage3DGate
        store={store}
        svgRef={svgRef}
        groundRef={groundRef}
        yaw={yaw}
        box={box}
        width={width}
        height={height}
        slab={slab}
        exact={exact}
        wet={wet}
        onLive={setLive}
        live={live}
        onWaiting={setWaiting}
        onSettled={setSettled}
      />
    </div>
  );
}

type Stage3DProps = {
  store: UprightStore;
  svgRef: React.RefObject<SVGSVGElement | null>;
  groundRef: React.RefObject<SVGGElement | null>;
  yaw: number;
  box: { x: number; y: number; w: number; h: number };
  width: number;
  height: number;
  slab: number;
  exact: boolean;
  wet: boolean;
  onLive: (live: boolean) => void;
};

const Stage3D = React.lazy(() => import("../scene3d/stage-3d"));

const SettledContext = React.createContext(true);

/**
 * Inside a stage: is its picture final (3D up, or not coming)? A timing
 * task waits for it before starting its clock. Outside one, always true.
 */
export function useStageSettled() {
  return React.useContext(SettledContext);
}

/** How long a stage waits for its 3D before keeping the drawing for good. */
const GIVE_UP_MS = 6000;

/**
 * A stalled picture: this many frames in a row, each more than `STALL_MS`
 * after the one before (under 2.5 frames a second), with the page on
 * screen. One long frame (a model being built) is not a stall.
 */
const STALL_MS = 400;
const STALLS = 3;

/**
 * Anything wrong in 3D (a model that would not load with no connection, a
 * lost graphics context) leaves the drawing as it is: the lesson goes on.
 */
export class Fallback2d extends React.Component<
  { children: React.ReactNode; onFail?: () => void },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onFail?.();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Can this device draw in 3D at all (asked once a visit)? */
function deviceDraws3d(): boolean {
  const conn = (navigator as { connection?: { saveData?: boolean } })
    .connection;
  if (conn?.saveData) return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}
let device3d: boolean | null = null;

/**
 * Draw in 3D here? The device is asked once a visit; `?scene=2d` (to
 * compare with the drawing) is read from the address each time, so it
 * lasts only as long as it is in the address.
 */
export function canDraw3d(search?: string): boolean {
  if (typeof window === "undefined") return false;
  const query = search ?? window.location.search;
  if (new URLSearchParams(query).get("scene") === "2d") return false;
  device3d ??= deviceDraws3d();
  return device3d;
}

/**
 * The stage in 3D, laid over its drawing while it is on (or near) the
 * screen: made when it comes near, thrown away when it is far, so a lesson
 * with many scenes holds only a couple of 3D pictures at once.
 */
function Stage3DGate({
  live,
  onWaiting,
  onSettled,
  ...props
}: Stage3DProps & {
  /** The 3D picture is up. */
  live: boolean;
  /** The 3D picture is on its way (the drawing is dimmed under the loader). */
  onWaiting: (waiting: boolean) => void;
  /** The picture is final: 3D up, or not coming. */
  onSettled: (settled: boolean) => void;
}) {
  const host = React.useRef<HTMLDivElement>(null);
  const [near, setNear] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [noWebgl, setNoWebgl] = React.useState(false);
  const { onLive } = props;
  // Read again on each move to another address (`?scene=2d` comes and goes).
  const { search } = useLocation();
  React.useEffect(() => {
    if (!canDraw3d(search)) {
      setNoWebgl(true);
      setNear(false);
      return;
    }
    setNoWebgl(false);
    const el = host.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setNoWebgl(true);
      return;
    }
    let heard = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        heard = true;
        setNear(Boolean(entry?.isIntersecting));
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(el);
    // A page the browser is not drawing (a hidden tab) may never hear from
    // the observer: look for ourselves, so the stage still settles and its
    // tasks can be played.
    const look = window.setTimeout(() => {
      if (heard) return;
      const box = el.getBoundingClientRect();
      setNear(box.bottom > -300 && box.top < window.innerHeight + 300);
    }, 1500);
    return () => {
      observer.disconnect();
      window.clearTimeout(look);
    };
  }, [search]);
  React.useEffect(() => {
    if (!near) onLive(false);
  }, [near, onLive]);
  // A 3D picture that takes too long is not swapped in later, under a
  // learner already playing: the drawing stays for this stage.
  React.useEffect(() => {
    if (!near || live || failed) return;
    const timer = window.setTimeout(() => setFailed(true), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [near, live, failed]);
  // A phone that cannot keep up (frames far apart, again and again, while
  // the page is on screen) goes back to the drawing, here and for the rest
  // of the visit: a picture that stalls the lesson is worse than none.
  React.useEffect(() => {
    if (!live) return;
    let last = performance.now();
    let slow = 0;
    let frame = 0;
    const tick = (now: number) => {
      const gap = now - last;
      last = now;
      if (document.visibilityState === "visible") {
        slow = gap > STALL_MS ? slow + 1 : 0;
        if (slow >= STALLS) {
          device3d = false;
          setFailed(true);
          onLive(false);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live, onLive]);
  React.useEffect(() => {
    onSettled(noWebgl || failed || live);
  }, [noWebgl, failed, live, onSettled]);
  // The loader shows only for a wait long enough to notice: a scene whose
  // 3D is already here goes straight to it, with no flash.
  const loading = near && !live && !failed;
  const [showLoader, setShowLoader] = React.useState(false);
  React.useEffect(() => {
    if (!loading) {
      setShowLoader(false);
      return;
    }
    const timer = window.setTimeout(() => setShowLoader(true), 250);
    return () => window.clearTimeout(timer);
  }, [loading]);
  React.useEffect(() => onWaiting(showLoader), [showLoader, onWaiting]);
  return (
    <div ref={host} className="pointer-events-none absolute inset-0">
      {near && !failed ? (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: live ? 1 : 0 }}
        >
          <Fallback2d
            onFail={() => {
              setFailed(true);
              onLive(false);
            }}
          >
            <React.Suspense fallback={null}>
              <Stage3D {...props} />
            </React.Suspense>
          </Fallback2d>
        </div>
      ) : null}
      {/* In a corner, clear of what the scene is about. */}
      <div
        aria-hidden={!showLoader}
        className={cn(
          // On a phone the picture is drawn wider than its frame
          // (`phoneTrim`): the chip sits in from the part cut off.
          "absolute right-3 bottom-3 transition-opacity duration-300 max-sm:right-[calc(var(--iso-trim,0)*100%+0.75rem)]",
          showLoader ? "opacity-100" : "opacity-0",
        )}
      >
        {showLoader ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-1.5 rounded-soft border border-line bg-surface/90 py-1 pr-2.5 pl-1.5 shadow-sm backdrop-blur-sm"
          >
            <TrafficLoader size="sm" aria-hidden className="h-6 w-auto" />
            <TrafficLoaderStatus className="text-[12px] font-semibold">
              Loading 3D
            </TrafficLoaderStatus>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The phone crop of a stage: the picture drawn wider than its frame, by as
 * much as cuts `trim` of the way into the slab's empty left and right tips
 * (the frame's `overflow: hidden` does the cutting; `scenes.css` applies it
 * under 640px only). Returned as a class and a style, for the stage's own
 * picture, or for a box holding the picture and a layer laid over it.
 */
export function phoneTrim({
  width,
  height,
  yaw = 0,
  top = 30,
  slab = 9,
  trim = 0.55,
}: {
  width: number;
  height: number;
  yaw?: number;
  top?: number;
  slab?: number;
  trim?: number;
}): { className: string; style: React.CSSProperties } | null {
  if (trim <= 0) return null;
  const cam = camera(yaw);
  const box = boundsOf(cam, width, height, { top, slab: slab + 6 });
  const xs = [
    cam.project(0, 0)[0],
    cam.project(width, 0)[0],
    cam.project(0, height)[0],
    cam.project(width, height)[0],
  ].sort((p, q) => p - q);
  // The emptier tip decides less: never cut past either one's share.
  const tip = Math.min(xs[1]! - xs[0]!, xs[3]! - xs[2]!);
  const fraction = Math.min(0.2, (tip * trim) / box.w);
  if (fraction < 0.01) return null;
  return {
    className: "iso-phone-trim",
    style: { "--iso-trim": round(fraction, 4) } as React.CSSProperties,
  };
}

/** Stands its children up at a spot on the flat: drawn in the picture's units, y up negative. */
export function Stand({
  x = 0,
  y = 0,
  three,
  children,
  ...rest
}: {
  x?: number;
  y?: number;
  /**
   * What it is in the 3D picture; left out, the drawing itself stands
   * there. `false` leaves it out of the 3D picture.
   */
  three?: Three | false;
  children: React.ReactNode;
} & Omit<React.SVGProps<SVGGElement>, "x" | "y">) {
  const cam = useCamera();
  const ref = React.useRef<SVGGElement>(null);
  const inside = React.useContext(InsideUpright);
  useUpright(ref, inside ? false : (three ?? { kind: "billboard" }));
  return (
    <g
      ref={ref}
      data-upright=""
      transform={
        x || y ? `translate(${round(x, 2)} ${round(y, 2)})` : undefined
      }
      {...rest}
    >
      <g transform={cam.upright}>
        <InsideUpright.Provider value>{children}</InsideUpright.Provider>
      </g>
    </g>
  );
}

/**
 * A raised part of the ground, `z` high: its top drawn as `fill`, and the
 * sides that face you in `side`. Negative `z` sinks it (a slab's sides).
 */
export function Block({
  x,
  y,
  w,
  h,
  z,
  fill,
  side,
  rx,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  fill: string;
  side: string;
  rx?: number;
}) {
  const cam = useCamera();
  const ref = React.useRef<SVGGElement>(null);
  const inside = React.useContext(InsideUpright);
  useUpright(
    ref,
    inside ? false : { kind: "block", x, y, w, h, z, fill, side },
  );
  const lift = liftOf(cam, z);
  const corners: [number, number][] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const faces: React.ReactNode[] = [];
  for (let i = 0; i < 4; i += 1) {
    const [x1, y1] = corners[i]!;
    const [x2, y2] = corners[(i + 1) % 4]!;
    const nx = y2 - y1;
    const ny = x1 - x2;
    const len = Math.hypot(nx, ny) || 1;
    const facing = cam.b * (nx / len) + cam.d * (ny / len);
    if (facing <= 0.001) continue;
    const shade = cam.a * (nx / len) + cam.c * (ny / len);
    const points = [
      [x1, y1],
      [x2, y2],
      [x2 + lift[0], y2 + lift[1]],
      [x1 + lift[0], y1 + lift[1]],
    ]
      .map(([px, py]) => `${round(px!, 2)},${round(py!, 2)}`)
      .join(" ");
    faces.push(
      <polygon
        key={i}
        points={points}
        fill={side}
        style={{ filter: `brightness(${round(1 - shade * 0.22, 3)})` }}
      />,
    );
  }
  return (
    <g ref={ref} data-upright="">
      {faces}
      <rect
        x={round(x + lift[0], 2)}
        y={round(y + lift[1], 2)}
        width={w}
        height={h}
        rx={rx}
        fill={fill}
      />
    </g>
  );
}

/** The move on the flat that lifts a thing `z` up the picture. */
export function liftOf(cam: Camera, z: number): [number, number] {
  // Solve [a c; b d] · v = (0, -z · rise).
  const sy = -z * cam.rise;
  const det = cam.a * cam.d - cam.b * cam.c;
  return [(-cam.c * sy) / det, (cam.a * sy) / det];
}

/**
 * Paint on top of a raised part of the ground, `z` high: a yellow kerb, a
 * grass strip, a parking bay on a pavement. Drawn lifted in the drawing,
 * and in 3D laid on the block's top (`scene3d/ground.ts` takes it as a
 * layer of its own at that height), never buried under the block.
 */
export function OnTop({
  z,
  children,
}: {
  z: number;
  children: React.ReactNode;
}) {
  const cam = useCamera();
  const [x, y] = liftOf(cam, z);
  return (
    <g data-on-top={z} transform={`translate(${round(x, 2)} ${round(y, 2)})`}>
      {children}
    </g>
  );
}

/** Sorts things standing on the flat far to near, for drawing in order. */
export function depthOf<T extends { x: number; y: number }>(
  cam: Camera,
  things: readonly T[],
): T[] {
  return [...things].sort((p, q) => cam.depth(p.x, p.y) - cam.depth(q.x, q.y));
}

/** One of the photographed pictures, standing where it stands. */
function Picture({
  name,
  frame,
  size = 1,
}: {
  name: IsoName;
  frame: number;
  size?: number;
}) {
  const frames = ISO[name] as readonly {
    src: string;
    w: number;
    h: number;
    ax: number;
    ay: number;
  }[];
  const pic = frames[frame % frames.length]!;
  return (
    <image
      href={pic.src}
      x={round(-pic.ax * size, 2)}
      y={round(-pic.ay * size, 2)}
      width={round(pic.w * size, 2)}
      height={round(pic.h * size, 2)}
      preserveAspectRatio="none"
    />
  );
}

/** A tree, a person, a building, a lamp: standing at x, y, facing `heading`. */
export function Thing({
  name,
  x = 0,
  y = 0,
  heading = 90,
  size,
}: {
  name: IsoName;
  x?: number;
  y?: number;
  /** Which way its front faces on the flat: 90 is towards you. */
  heading?: number;
  size?: number;
}) {
  const cam = useCamera();
  return (
    <Stand x={x} y={y} three={{ kind: "model", name, heading, size }}>
      <Picture name={name} frame={frameOf(heading, cam.yaw)} size={size} />
    </Stand>
  );
}

/**
 * Someone walking: one picture for each way they turn on their track, all
 * but one hidden (`useTracks` steps them as they turn, as it does a car's).
 */
export function Walker({
  name,
  heading,
  turns,
  size,
}: {
  name: IsoName;
  heading: number;
  turns: readonly number[];
  size?: number;
}) {
  const cam = useCamera();
  const first = frameOf(heading, cam.yaw);
  const frames = [first];
  for (const turn of turns) {
    const f = frameOf(turn, cam.yaw);
    if (!frames.includes(f)) frames.push(f);
  }
  if (frames.length === 1) {
    return <Thing name={name} heading={heading} size={size} />;
  }
  return (
    <>
      {frames.map((frame) => (
        <g
          key={frame}
          data-frame={frame}
          style={{ opacity: frame === first ? 1 : 0 }}
        >
          <Thing
            name={name}
            heading={(frame * 360) / FRAMES - cam.yaw}
            size={size}
          />
        </g>
      ))}
    </>
  );
}

export type IsoVehicle =
  | "you"
  | "saloon-white"
  | "car-silver"
  | "car-white"
  | "car-blue"
  | "car-grey"
  | "car-red"
  | "matatu"
  | "lorry"
  | "pickup";

/** How long and wide each is on the flat, nose to tail (for brake lights). */
const BODY: Record<IsoVehicle, { length: number; breadth: number; z: number }> =
  {
    you: { length: 39, breadth: 18, z: 6 },
    "saloon-white": { length: 39, breadth: 18, z: 6 },
    "car-silver": { length: 37, breadth: 18, z: 6 },
    "car-white": { length: 41, breadth: 18, z: 6 },
    "car-blue": { length: 40, breadth: 18.5, z: 7 },
    "car-grey": { length: 42, breadth: 19, z: 7 },
    "car-red": { length: 39, breadth: 18, z: 6 },
    matatu: { length: 49, breadth: 21, z: 7 },
    lorry: { length: 66, breadth: 22, z: 9 },
    pickup: { length: 43, breadth: 18, z: 7 },
  };

/**
 * A vehicle standing on its spot, heading `heading` (degrees clockwise on
 * the flat, 0 to the right). One that turns on a track also lists the
 * other headings it takes (`turns`; `useTracks` shows the right one).
 */
export function Vehicle({
  name,
  heading,
  turns,
  track,
  braking,
}: {
  name: IsoVehicle;
  heading: number;
  turns?: readonly number[];
  /** The track that moves it (`tracks.facing` gives it): how it heads in 3D. */
  track?: Track;
  braking?: boolean;
}) {
  const cam = useCamera();
  const ref = React.useRef<SVGGElement>(null);
  const inside = React.useContext(InsideUpright);
  useUpright(
    ref,
    inside ? false : { kind: "vehicle", name, heading, track, braking },
  );
  const first = frameOf(heading, cam.yaw);
  const frames = [first];
  for (const turn of turns ?? []) {
    const f = frameOf(turn, cam.yaw);
    if (!frames.includes(f)) frames.push(f);
  }
  const one = frames.length === 1;
  return (
    <g ref={ref} data-upright="" transform={cam.upright}>
      {frames.map((frame) => (
        <g
          key={frame}
          data-frame={one ? undefined : frame}
          style={one ? undefined : { opacity: frame === first ? 1 : 0 }}
        >
          <Picture name={name} frame={frame} />
          {braking ? (
            <BrakeLights
              cam={cam}
              heading={frame * (360 / ISO[name].length) - cam.yaw}
              body={BODY[name]}
            />
          ) : null}
        </g>
      ))}
    </g>
  );
}

function BrakeLights({
  cam,
  heading,
  body,
}: {
  cam: Camera;
  heading: number;
  body: { length: number; breadth: number; z: number };
}) {
  const r = (heading * Math.PI) / 180;
  const dx = Math.cos(r);
  const dy = Math.sin(r);
  // Only when its back is towards you.
  if (cam.depth(dx, dy) > -0.15) return null;
  const back = -body.length / 2 + 1;
  const half = body.breadth / 2 - 2.5;
  const lamps = [-half, half].map((side) => {
    const px = back * dx - side * dy;
    const py = back * dy + side * dx;
    return cam.project(px, py, body.z);
  });
  return (
    <g fill="#ff3b30">
      {lamps.map(([sx, sy], i) => (
        <g key={i}>
          <circle cx={round(sx, 2)} cy={round(sy, 2)} r="5" opacity="0.25" />
          <circle cx={round(sx, 2)} cy={round(sy, 2)} r="2" />
        </g>
      ))}
    </g>
  );
}

/**
 * A boda boda and its rider, side on: drawn here (no free model of one
 * exists), facing right or left as it heads.
 */
export function Boda({
  heading,
  braking,
}: {
  heading: number;
  braking?: boolean;
}) {
  const cam = useCamera();
  const ref = React.useRef<SVGGElement>(null);
  const inside = React.useContext(InsideUpright);
  useUpright(ref, inside ? false : { kind: "boda", heading, braking });
  const r = ((heading + cam.yaw) * Math.PI) / 180;
  const left = Math.cos(r) < 0;
  return (
    <g ref={ref} data-upright="" transform={cam.upright}>
      <ellipse cx="2" cy="1" rx="15" ry="4" fill="#050608" opacity="0.3" />
      <g transform={left ? "scale(-1 1)" : undefined}>
        {/* wheels */}
        <circle cx="-10" cy="-5" r="5" fill="#15171b" />
        <circle cx="10" cy="-5" r="5" fill="#15171b" />
        <circle cx="-10" cy="-5" r="2" fill="#8c9099" />
        <circle cx="10" cy="-5" r="2" fill="#8c9099" />
        {/* frame, tank, seat */}
        <path
          d="M-10 -5 L-2 -10 L8 -10 L10 -5"
          stroke="#2a2d33"
          strokeWidth="2"
          fill="none"
        />
        <path d="M-6 -12 h10 l4 -2 v4 h-14 z" fill="#b8141b" />
        <rect x="-11" y="-13" width="9" height="3" rx="1.5" fill="#16181d" />
        <path d="M8 -11 l3 -7" stroke="#2a2d33" strokeWidth="1.6" />
        {/* rider */}
        <path d="M-7 -13 l2 -10 h6 l3 9 z" fill="#1f6feb" />
        <path
          d="M-1 -21 l8 3"
          stroke="#1f6feb"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M-4 -13 l4 6 h3"
          stroke="#23262c"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="-1" cy="-27" r="4.6" fill="#f4f4ee" />
        <path d="M0.6 -30 a4.6 4.6 0 0 1 3 4.4 h-3 z" fill="#16181d" />
        {braking ? <circle cx="-14" cy="-11" r="2.4" fill="#ff3b30" /> : null}
      </g>
    </g>
  );
}

/** A road sign on its post, its face to you. */
export function Sign({
  kind,
  x,
  y,
  size = 1,
}: {
  kind: "stop" | "give-way";
  x: number;
  y: number;
  size?: number;
}) {
  const cam = useCamera();
  const post = 30 * cam.rise;
  return (
    <Stand x={x} y={y} three={{ kind: "sign", sign: kind, size }}>
      <ellipse cx="2" cy="0.5" rx="5" ry="2" fill="#050608" opacity="0.3" />
      <rect
        x="-1.4"
        y={-post}
        width="2.8"
        height={post}
        rx="1"
        fill="#b9bec4"
      />
      <rect x="0.4" y={-post} width="1" height={post} fill="#8a9097" />
      <g
        transform={`translate(0 ${round(-post - 10 * size, 2)}) scale(${size})`}
      >
        {kind === "stop" ? (
          <g>
            <polygon
              points="-5.4,-13 5.4,-13 13,-5.4 13,5.4 5.4,13 -5.4,13 -13,5.4 -13,-5.4"
              fill="#c8102e"
              stroke="#fff"
              strokeWidth="1.4"
            />
            <text
              x="0"
              y="2.6"
              textAnchor="middle"
              fontSize="7.4"
              fontWeight="800"
              fill="#fff"
              fontFamily="system-ui, sans-serif"
            >
              STOP
            </text>
          </g>
        ) : (
          <polygon
            points="-13,-10 13,-10 0,13"
            fill="#fff"
            stroke="#c8102e"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        )}
      </g>
    </Stand>
  );
}

/** A soft dark patch on the ground under something drawn by hand. */
export function GroundShade({ rx, ry }: { rx: number; ry: number }) {
  return <ellipse rx={rx} ry={ry} fill="#050608" opacity="0.3" />;
}

/**
 * The pictures a scene draws, for fetching before it shows: each thing,
 * with the headings it takes in the scene (left out: as it stands, 90).
 * A scene module exports its list as `PICTURES` (`lazy-blocks.tsx`).
 */
export function picturesOf(
  yaw: number,
  uses: Partial<Record<IsoName, readonly number[]>>,
): string[] {
  const urls = new Set<string>();
  for (const [name, headings] of Object.entries(uses) as [
    IsoName,
    readonly number[] | undefined,
  ][]) {
    const frames = ISO[name] as readonly { src: string }[];
    for (const heading of headings ?? [90]) {
      const pic = frames[frameOf(heading, yaw) % frames.length];
      if (pic) urls.add(pic.src);
    }
  }
  return [...urls];
}

/** Fetches a scene's pictures and the ground's tiles; one that fails is simply drawn late. */
export function preloadPictures(urls: readonly string[]): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  const all = [...Object.values(GROUND).map((tile) => tile.src), ...urls];
  return Promise.all(
    all.map(
      (src) =>
        new Promise<void>((resolve) => {
          const image = new Image();
          image.onload = image.onerror = () => resolve();
          image.src = src;
        }),
    ),
  ).then(() => undefined);
}

// ---- keeping what moves on the slab ------------------------------------------

/*
 * A car that drives off the end, or a strip of road that scrolls by, is cut
 * where the slab ends, as if it came from (or went into) the rest of the
 * road. The cut is the slab and the room above it (`tall` units up), so
 * things standing near an edge keep their heads. Drawn inside an
 * `<IsoStage>`, on the flat.
 */
type P = [number, number];

/** The convex hull of some points (monotone chain). */
function hull(points: P[]): P[] {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cross = (o: P, a: P, b: P) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P[] = [];
  for (const p of sorted) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0
    ) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: P[] = [];
  for (const p of [...sorted].reverse()) {
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0
    ) {
      upper.pop();
    }
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export function StageClip({
  width,
  height,
  tall = 90,
  children,
}: {
  width: number;
  height: number;
  tall?: number;
  children: React.ReactNode;
}) {
  const cam = useCamera();
  const id = React.useId().replace(/:/g, "");
  const [lx, ly] = liftOf(cam, tall);
  const corners: P[] = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  const points = hull([
    ...corners,
    ...corners.map(([x, y]): P => [x + lx, y + ly]),
  ])
    .map(([x, y]) => `${round(x, 2)},${round(y, 2)}`)
    .join(" ");
  return (
    <>
      <defs>
        <clipPath id={`clip-${id}`}>
          <polygon points={points} />
        </clipPath>
      </defs>
      <g clipPath={`url(#clip-${id})`}>{children}</g>
    </>
  );
}
