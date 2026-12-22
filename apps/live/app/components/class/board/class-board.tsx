/**
 * The class's board on one screen (docs/live/classroom.md, The board): the
 * Model Town Board's 3D table (`table-3d.tsx`, from `@workspace/board-3d`)
 * with the class on it, a camera that pans and zooms (drag, pinch, the
 * wheel) and leans back or looks straight down, and the tool in hand (move
 * pieces, draw, point, label, place, rub out).
 *
 * The camera is a box of board kept in a ref and read by the 3D camera
 * every frame (`camera-3d.ts`), so moving it redraws nothing in React.
 * Every pointer lands here, not on the canvas, and is turned into board
 * metres through the same camera. The host's camera is sent to the class a
 * few times a second; a learner's follows it, or the car, or their own hand.
 */
import {
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  useDndMonitor,
} from "@dnd-kit/core";
import type { Sponsor } from "@workspace/board-3d/school";
import type { BoardCarId } from "@workspace/board-core/cars";
import {
  clampToBoard,
  MAX_STROKE_POINTS,
  type Op,
  type PieceKind,
  type Point,
  type Pose2,
} from "@workspace/live-protocol/board";
import {
  DRIVEN,
  freeSpot,
  inLane,
  isVehicle,
  pieceSize,
  pointOnRoad,
  whyNoSpot,
} from "@workspace/live-protocol/footprint";
import type { Camera } from "@workspace/live-protocol/room";
import { Icon } from "@workspace/ui/components/icons/icon";
import {
  FinishIcon,
  NoIcon,
  PinIcon,
} from "@workspace/ui/components/icons/icons";
import { cn } from "@workspace/ui/lib/utils";
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  distanceToStroke,
  easeCamera,
  FINISH,
  FINISH_REACH,
  headingAt,
  parkedCar,
  PEN_METRES,
  ROUNDABOUT,
  sameCamera,
  SCHOOL_CAR,
  thinStroke,
  zoomAt,
} from "~/lib/class/board-view";
import {
  ANGLES,
  behind,
  groundAt,
  keeping,
  tiltOf,
  turnOf,
  wrapTurn,
} from "~/lib/class/camera-3d";
import { capture } from "~/lib/class/capture";
import { boxesTouch } from "~/lib/class/contact";
import { toast } from "~/lib/class/notify";
import { sfx } from "~/lib/class/sfx";
import {
  type ClassStore,
  type DragItem,
  mayBuild,
  mayUse,
  useClass,
  useClassStore,
} from "~/lib/class/store";
import { tierOfScreen } from "~/lib/class/tier";
import { useBoardKeys } from "~/lib/class/use-board-keys";

import { PieceIcon } from "./piece-icon";
import { ClassTable, type ViewRefs } from "./table-3d";

/** How close the camera follows a car. */
const CAR_SPAN = 34;
/**
 * Holding a piece over the board, the camera leans in toward it (owner,
 * 2026-12-21: "slight zooming when dragging to road"): to this share of
 * what it showed, never nearer than `PLACE_NEAREST` metres across.
 */
const PLACE_ZOOM = 0.78;
const PLACE_NEAREST = 40;

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The host's camera goes to the class this often at most. */
const CAMERA_EVERY = 250;
/** The laser goes this often; the plain cursor less (docs/live/live-together.md). */
const POINTER_EVERY = 33;
const CURSOR_EVERY = 66;
/** A press with the Pointer shorter than this (ms) is a ping. */
const PING_TAP = 280;
/** After "Look here", the instructor's old camera is ignored this long. */
const FOCUS_HOLD = 1500;
/** A press that moves less than this (px) is a tap. */
const TAP = 6;
/** Points round a drawn circle. */
const RING_POINTS = 40;

/** A ring of points round `centre` through `edge`, closed. */
function ring(centre: Point, edge: Point): Point[] {
  const r = Math.max(0.5, Math.hypot(edge.x - centre.x, edge.z - centre.z));
  return Array.from({ length: RING_POINTS + 1 }, (_, i) => {
    const a = (i / RING_POINTS) * Math.PI * 2;
    return { x: centre.x + Math.cos(a) * r, z: centre.z + Math.sin(a) * r };
  });
}

/** What this person's rubber may take: their own ink, and the board's things if allowed. */
function mayErase(
  s: ClassStore,
  staff: boolean,
  what: "ink" | "piece" | "label",
  id: string,
): boolean {
  if (staff) return true;
  const me = s.room.people[s.me];
  const board = s.room.board;
  if (what === "ink") {
    return board.ink.find((x) => x.id === id)?.by === s.me;
  }
  if (!me?.perms.board) return false;
  if (what === "piece") {
    return board.pieces.some((x) => x.id === id && !x.locked);
  }
  return true;
}

/** The piece under a board point: a little wider than it is, so small ones are easy to pick. */
function pieceAt(s: ClassStore, at: Point): string | null {
  const pieces = s.room.board.pieces;
  for (let i = pieces.length - 1; i >= 0; i -= 1) {
    const piece = pieces[i]!;
    const size = pieceSize(piece);
    if (
      boxesTouch(
        { ...piece.pose, length: size.length + 1, width: size.width + 1 },
        { x: at.x, z: at.z, heading: 0, length: 0.2, width: 0.2 },
      )
    ) {
      return piece.id;
    }
  }
  return null;
}

/** Nobody is driving the school car: the instructor may place it. */
const idle = (s: ClassStore) =>
  s.room.control.holder === null && !s.hostDriving;

/**
 * What the move tool would take at a board point, if this person may move
 * it: the finish, the school car (staff, while nobody drives), or a piece.
 */
function grabAt(s: ClassStore, at: Point, staff: boolean): string | null {
  const board = s.room.board;
  if (staff && board.finish) {
    const d = Math.hypot(at.x - board.finish.x, at.z - board.finish.z);
    if (d < FINISH_REACH) return FINISH;
  }
  if (staff && idle(s)) {
    const car = parkedCar(s.room);
    if (
      boxesTouch(
        { ...car, length: DRIVEN.length + 0.6, width: DRIVEN.width + 0.6 },
        { x: at.x, z: at.z, heading: 0, length: 0.2, width: 0.2 },
      )
    ) {
      return SCHOOL_CAR;
    }
  }
  const id = pieceAt(s, at);
  if (!id) return null;
  const piece = board.pieces.find((p) => p.id === id);
  const may = mayBuild(staff, s.room.people[s.me]?.perms);
  return piece && may && !piece.locked ? id : null;
}

/**
 * A scroll from a trackpad's two fingers, not a mouse wheel's notches: a
 * wheel moves in whole steps of about 100, straight up and down.
 */
function trackpadScroll(e: WheelEvent): boolean {
  if (e.deltaMode !== 0) return false;
  if (e.deltaX !== 0) return true;
  const y = Math.abs(e.deltaY);
  return !Number.isInteger(e.deltaY) || y < 40 || y % 50 !== 0;
}

/** A board point inside a box's four corners on the ground (a convex shape). */
function inside(corners: Point[], at: Point): boolean {
  let sign = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    const cross = (b.x - a.x) * (at.z - a.z) - (b.z - a.z) * (at.x - a.x);
    if (cross === 0) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

/**
 * A right click with something picked: it goes there, as an order. The
 * school car parks there (the start), the finish moves there, and pieces
 * go keeping their places to each other, each facing its lane, each in the
 * nearest room. Locked pieces stay. Says whether anything went.
 */
function orderTo(s: ClassStore, at: Point, staff: boolean): boolean {
  const send = (op: Op) =>
    s.send({ type: "op", clientOpId: crypto.randomUUID(), op });
  if (staff && s.selected === FINISH && s.room.board.finish) {
    if (!pointOnRoad(at.x, at.z)) {
      refuseAt("driven", undefined, { ...at, heading: 0 });
      return false;
    }
    send({ type: "finish.set", point: at });
  } else if (staff && s.selected === SCHOOL_CAR && idle(s)) {
    const spot = freeSpot(
      s.room.board,
      "car",
      undefined,
      inLane("car", { ...at, heading: headingAt(at.x, at.z) }),
    );
    if (!spot) {
      refuseAt("driven", undefined, { ...at, heading: headingAt(at.x, at.z) });
      return false;
    }
    send({ type: "start.set", pose: spot });
  } else {
    const ids = s.group.length ? s.group : s.selected ? [s.selected] : [];
    const pieces = s.room.board.pieces.filter(
      (p) => ids.includes(p.id) && !p.locked,
    );
    if (!pieces.length) return false;
    const mid = {
      x: pieces.reduce((t, p) => t + p.pose.x, 0) / pieces.length,
      z: pieces.reduce((t, p) => t + p.pose.z, 0) / pieces.length,
    };
    // Each move is tried on the board as the moves before it left it.
    let board = s.room.board;
    let sent = 0;
    for (const piece of pieces) {
      const to = clampToBoard({
        x: at.x + piece.pose.x - mid.x,
        z: at.z + piece.pose.z - mid.z,
        heading: piece.pose.heading,
      });
      // In its lane, facing the way that lane's traffic goes.
      const want = inLane(piece.kind, to);
      const spot = freeSpot(
        board,
        piece.kind,
        piece.model,
        want,
        piece.id,
        s.localCar ?? s.room.car,
      );
      if (!spot) continue;
      send({ type: "piece.move", id: piece.id, pose: spot });
      board = {
        ...board,
        pieces: board.pieces.map((p) =>
          p.id === piece.id ? { ...p, pose: spot } : p,
        ),
      };
      sent++;
    }
    if (!sent) {
      const first = pieces[0]!;
      refuseAt(first.kind, first.model, {
        ...at,
        heading: headingAt(at.x, at.z),
      });
      return false;
    }
  }
  s.markOrder(at);
  sfx("order");
  return true;
}

/** The mouse says what a click would do, as a strategy game's does. */
function cursorFor(s: ClassStore, over: string | null): string {
  switch (s.tool) {
    case "move":
      if (over) return "grab";
      // Something picked: a click elsewhere (the right button) sends it.
      return s.group.length || s.selected ? "crosshair" : "default";
    case "pen":
    case "arrow":
    case "circle":
      return "crosshair";
    case "erase":
      return "cell";
    case "label":
      return "text";
    case "pointer":
      return "pointer";
  }
}

/** The stroke under a board point, newest first. */
function strokeAt(s: ClassStore, at: Point): string | null {
  const ink = s.room.board.ink;
  for (let i = ink.length - 1; i >= 0; i -= 1) {
    const stroke = ink[i]!;
    const reach = PEN_METRES[stroke.width] / 2 + 0.8;
    if (distanceToStroke(stroke.points, at) <= reach) return stroke.id;
  }
  return null;
}

/** The colour a put-down piece wears: the chosen paint on a car, its own look on the rest. */
const colourFor = (kind: PieceKind, paint: string) =>
  kind === "car" || kind === "flipped-car" || kind === "broken-down"
    ? paint
    : "plain";

/**
 * Where a piece asked for at `pose` can stand: there, or the nearest room
 * along its lane (`freeSpot`), clear of the other pieces and the driven car.
 */
function roomFor(
  s: ClassStore,
  kind: PieceKind,
  model: BoardCarId | undefined,
  pose: Pose2,
  except: string | null = null,
): Pose2 | null {
  return freeSpot(
    s.room.board,
    kind,
    model,
    pose,
    except,
    s.localCar ?? s.room.car,
  );
}

/** Why nothing can go there, as a chip beside the held piece and as a toast. */
const NO_SPOT: Record<
  ReturnType<typeof whyNoSpot>,
  { chip: string; toast: string }
> = {
  off_road: {
    chip: "Roads only",
    toast: "Roads only: not the grass or the strip down the middle.",
  },
  in_the_way: {
    chip: "Something's there",
    toast: "No room there: something is in the way.",
  },
  not_a_bay: {
    chip: "Not a bay",
    toast: "Park it inside a bay, not on the corners at the ends of a row.",
  },
  too_big: {
    chip: "Cars only",
    toast: "Angle bays are for cars. A van or a lorry parks in a flush bay.",
  },
};

/** Why a piece held over the board cannot go there, in a word or two. */
function whyNot(
  kind: PieceKind | "driven",
  model: BoardCarId | null | undefined,
  pose: Pose2,
): string {
  return NO_SPOT[whyNoSpot(kind, model, pose)].chip;
}

/**
 * Says why nothing can go at `pose` (off the road, the car park's rules,
 * or no room near it), with the refusing sound.
 */
function refuseAt(
  kind: PieceKind | "driven",
  model: BoardCarId | null | undefined,
  pose: Pose2,
) {
  toast.error(NO_SPOT[whyNoSpot(kind, model, pose)].toast, { id: "no-room" });
  sfx("refuse");
}

/** The op that puts a piece down at `pose`, its vehicle if it is one. */
function addOp(
  s: ClassStore,
  kind: PieceKind,
  pose: Pose2,
  model?: BoardCarId,
) {
  return {
    type: "piece.add",
    kind,
    colour: colourFor(kind, s.pieceColour),
    ...(isVehicle(kind) ? { model: model ?? s.pieceModel } : {}),
    pose,
  } as const;
}

/** Where a drag's pointer is now (client px). */
function dragPoint(e: DragMoveEvent | DragEndEvent) {
  const start = e.activatorEvent as PointerEvent;
  return { x: start.clientX + e.delta.x, y: start.clientY + e.delta.y };
}

type Action =
  | {
      kind: "pan";
      startCam: Camera;
      at: Point;
      moved: boolean;
      sx: number;
      sy: number;
      piece: string | null;
      /** A right click: left where it was, it sends what is picked there. */
      order?: boolean;
    }
  /** A box dragged with the mouse round pieces, to pick them together. */
  | { kind: "box"; sx: number; sy: number }
  | { kind: "pinch"; startCam: Camera; at: Point; dist: number }
  | {
      kind: "drag";
      id: string;
      offset: Point;
      pose: Pose2;
      /** Nowhere near the finger has room for it. */
      blocked: boolean;
      sx: number;
      sy: number;
      moved: boolean;
    }
  | {
      kind: "label";
      id: string;
      offset: Point;
      from: Point;
      at: Point;
      sx: number;
      sy: number;
      moved: boolean;
    }
  | { kind: "draw"; points: Point[]; arrow: boolean }
  | { kind: "circle"; centre: Point; points: Point[] }
  | { kind: "point"; t0: number; sx: number; sy: number; at: Point }
  | { kind: "erase"; gone: Set<string> }
  | { kind: "none" };

export function ClassBoard({
  staff,
  school,
  className,
  children,
  onLabelAt,
}: {
  staff: boolean;
  /** The class's school: its paint on the car, its logo on the table. */
  school: Sponsor | null;
  className?: string;
  /** Overlays drawn over the board (HTML, in screen space). */
  children?: ReactNode;
  /** The label tool was used here: ask for the words. */
  onLabelAt?: (at: Point) => void;
}) {
  const store = useClassStore();
  const wrap = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const cam = useRef<Camera>(ROUNDABOUT);
  const target = useRef<Camera | null>(null);
  const aspect = useRef(1);
  const view = useRef<ViewRefs>({ cam, aspect }).current;
  /** How low the view rides behind the car. */
  const lean = useRef<number>(ANGLES[2].tilt);
  const redraw = useRef<(() => void) | null>(null);
  const [tier] = useState(tierOfScreen);
  const [labelGhost, setLabelGhost] = useState<{
    id: string;
    at: Point;
  } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const action = useRef<Action>({ kind: "none" });
  const focusUntil = useRef(0);
  /** A piece held over the board: where, and how near the camera leans. */
  const placing = useRef<{ x: number; y: number; span: number } | null>(null);
  const [stroke, setStroke] = useState<{
    points: Point[];
    arrow: boolean;
  } | null>(null);
  const [ghost, setGhost] = useState<{
    id: string;
    pose: Pose2;
    blocked: boolean;
  } | null>(null);
  /** The box being dragged, in the board's own pixels. */
  const [box, setBox] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  useBoardKeys(staff);

  /** The camera moved: one more frame. */
  const apply = useCallback(() => redraw.current?.(), []);
  const onReady = useCallback((invalidate: () => void) => {
    redraw.current = invalidate;
  }, []);

  /** Where a client point (px) is across and down the board's box, 0 to 1. */
  const fractionOf = useCallback((x: number, y: number) => {
    const rect = wrap.current?.getBoundingClientRect();
    if (!rect) return { fx: 0.5, fy: 0.5 };
    return {
      fx: (x - rect.left) / Math.max(1, rect.width),
      fy: (y - rect.top) / Math.max(1, rect.height),
    };
  }, []);

  /** A client point (px) as a board point (metres). */
  const toBoard = useCallback(
    (x: number, y: number): Point => {
      const { fx, fy } = fractionOf(x, y);
      return groundAt(cam.current, aspect.current, fx, fy);
    },
    [fractionOf],
  );

  /** The camera that keeps board point `at` under client point (x, y). */
  const cameraKeeping = useCallback(
    (start: Camera, at: Point, x: number, y: number, scale = 1): Camera => {
      const { fx, fy } = fractionOf(x, y);
      return keeping(start, at, fx, fy, aspect.current, scale);
    },
    [fractionOf],
  );

  /** Moved by hand: a learner stops following. */
  const byHand = useCallback(() => {
    target.current = null;
    const s = store.getState();
    if (s.follow !== "free") s.setFollow("free");
  }, [store]);

  /**
   * While someone presents, a learner's view stays on theirs: a pan, a
   * pinch or the wheel is turned back with a word.
   */
  const held = useCallback(() => {
    if (staff) return false;
    const s = store.getState();
    if (!s.room.presenter || s.room.control.holder === s.me) return false;
    const name = s.room.people[s.room.presenter]?.name ?? "The instructor";
    toast(`${name} is presenting. Your view follows theirs.`, {
      id: "presenting",
    });
    return true;
  }, [store, staff]);

  /**
   * Where this person points, for the class: staff always, a learner while
   * allowed to draw. At most every 66 ms (33 with the laser), the last
   * place always sent; nothing while still.
   */
  const shared = useRef({
    at: null as Point | null,
    sentAt: 0,
    timer: 0,
    gone: true,
  });
  const shareCursor = useCallback(
    (at: Point | null, force = false) => {
      const s = store.getState();
      const meNow = s.room.people[s.me];
      if (!meNow || !(staff || meNow.perms.draw)) return;
      const c = shared.current;
      if (!at && c.gone && !c.timer) return;
      c.at = at;
      const go = () => {
        c.timer = 0;
        c.sentAt = performance.now();
        const st = store.getState();
        if (!c.at) {
          c.gone = true;
          st.send({ type: "cursor", at: null });
          return;
        }
        c.gone = false;
        st.send({
          type: "cursor",
          at: c.at,
          laser: action.current.kind === "point",
          say: staff ? st.saying : null,
          picked: staff ? st.selected : null,
        });
      };
      const every =
        action.current.kind === "point" ? POINTER_EVERY : CURSOR_EVERY;
      const wait = every - (performance.now() - c.sentAt);
      if (force || wait <= 0) {
        if (c.timer) window.clearTimeout(c.timer);
        go();
      } else if (!c.timer) {
        c.timer = window.setTimeout(go, wait);
      }
    },
    [store, staff],
  );

  // A new line or a new pick goes out at once, where the cursor is.
  useEffect(
    () =>
      store.subscribe((s, prev) => {
        if (s.saying === prev.saying && s.selected === prev.selected) return;
        if (shared.current.at) shareCursor(shared.current.at, true);
      }),
    [store, shareCursor],
  );

  // The screen's shape.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      aspect.current = el.clientWidth / Math.max(1, el.clientHeight);
      apply();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [apply]);

  // The camera: eased toward its target every frame, the host's sent.
  useEffect(() => {
    let frame = 0;
    let sent: Camera | null = null;
    let sentAt = 0;
    let lastFocus = store.getState().room.board.focus?.at ?? 0;
    const loop = (now: number) => {
      const s = store.getState();
      const focus = s.room.board.focus;
      if (focus && focus.at !== lastFocus) {
        lastFocus = focus.at;
        target.current = {
          x: focus.x,
          z: focus.z,
          w: focus.span,
          h: focus.span,
          tilt: focus.tilt ?? tiltOf(cam.current),
          turn: focus.turn ?? turnOf(cam.current),
        };
        focusUntil.current = now + FOCUS_HOLD;
        if (!staff && s.follow === "free") s.setFollow("instructor");
      }
      const car = s.localCar ?? s.room.car;
      const busy =
        action.current.kind === "pan" || action.current.kind === "pinch";
      const parked = car ?? parkedCar(s.room);
      if (!busy) {
        if (s.follow === "car" && s.chase) {
          // Behind the car, turning with it: the driver's own way round.
          const span = Math.min(cam.current.w, cam.current.h, CAR_SPAN);
          target.current = behind(parked, span, lean.current);
        } else if (s.follow === "car" && car) {
          const span = Math.min(cam.current.w, cam.current.h, CAR_SPAN);
          target.current = {
            x: car.x,
            z: car.z,
            w: span,
            h: span,
            tilt: tiltOf(cam.current),
            turn: turnOf(cam.current),
          };
        } else if (
          !staff &&
          s.follow === "instructor" &&
          now > focusUntil.current
        ) {
          const theirs = s.room.camera ?? ROUNDABOUT;
          // The instructor rides behind the car: ride it here too, from
          // the car's own moves, smoother than their camera's.
          target.current = theirs.chase
            ? behind(parked, theirs.w, tiltOf(theirs))
            : theirs;
        }
      }
      // Off the car, the view stops riding it (and stops saying so).
      if (cam.current.chase && !(s.follow === "car" && s.chase)) {
        const theirs = !staff && s.follow === "instructor" && s.room.camera;
        if (!(theirs && theirs.chase)) {
          const { chase: _, ...rest } = cam.current;
          cam.current = rest;
          if (target.current?.chase) {
            const { chase: __, ...goal } = target.current;
            target.current = goal;
          }
        }
      }
      const held = placing.current;
      if (held && !busy) {
        const span = Math.max(cam.current.w, cam.current.h);
        if (span > held.span + 0.05) {
          const k = reducedMotion()
            ? held.span / span
            : 1 - (1 - held.span / span) * 0.12;
          cam.current = cameraKeeping(
            cam.current,
            toBoard(held.x, held.y),
            held.x,
            held.y,
            k,
          );
          apply();
        }
      }
      const goal = target.current;
      if (goal && !busy) {
        const next = easeCamera(
          cam.current,
          goal,
          s.follow === "car" || goal.chase ? 0.25 : 0.16,
        );
        cam.current = sameCamera(next, goal, 0.02) ? goal : next;
        if (cam.current === goal && s.follow === "free") target.current = null;
        apply();
      }
      if (now - sentAt > CAMERA_EVERY) {
        if (!sent || !sameCamera(sent, cam.current, 0.3)) {
          sent = cam.current;
          sentAt = now;
          s.setLooking(cam.current);
          if (staff) s.send({ type: "camera", camera: cam.current });
        }
      }
      frame = requestAnimationFrame(loop);
    };
    apply();
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [store, staff, apply, cameraKeeping, toBoard]);

  // Buttons outside the board: zoom, go somewhere, "Look here", the
  // angle, the turn, riding behind the car.
  useEffect(
    () =>
      store.subscribe((s, prev) => {
        if (!s.view || s.view === prev.view) return;
        const request = s.view.request;
        if (request.kind === "focus") {
          const c = cam.current;
          s.send({
            type: "op",
            clientOpId: crypto.randomUUID(),
            op: {
              type: "focus.set",
              focus: {
                x: c.x,
                z: c.z,
                span: Math.min(260, Math.max(10, Math.min(c.w, c.h))),
                tilt: tiltOf(c),
                turn: turnOf(c),
              },
            },
          });
          return;
        }
        if (held()) return;
        if (request.kind === "chase") {
          if (!request.on) {
            s.setChase(false);
            if (s.follow === "car" && !s.localCar) byHand();
            return;
          }
          if (s.follow !== "car") s.setFollow("car");
          s.setChase(true);
          return;
        }
        if (request.kind === "angle" && s.follow === "car" && s.chase) {
          lean.current = request.tilt;
          return;
        }
        const riding = s.follow === "car" && s.chase;
        if (riding && request.kind === "turn") return;
        if (riding) s.setChase(false);
        const now = target.current ?? cam.current;
        if (request.kind === "angle") {
          if (s.follow !== "car") byHand();
          target.current = { ...now, tilt: request.tilt };
          return;
        }
        if (request.kind === "turn") {
          if (s.follow !== "car") byHand();
          const to = request.to ?? turnOf(now) + (request.by ?? 0);
          target.current = { ...now, turn: wrapTurn(to) };
          return;
        }
        byHand();
        if (request.kind === "zoom") {
          cam.current = zoomAt(cam.current, request.factor, cam.current);
          apply();
        } else {
          // A place keeps the angle and turn unless it brings its own.
          target.current = {
            tilt: tiltOf(now),
            turn: turnOf(now),
            ...request.camera,
          };
        }
      }),
    [store, apply, byHand, held],
  );

  // The wheel (and a trackpad's pinch) zooms where the pointer is.
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (held()) return;
      byHand();
      if (!e.ctrlKey && trackpadScroll(e)) {
        // Two fingers on a trackpad slide the board, as in a map.
        cam.current = cameraKeeping(
          cam.current,
          toBoard(e.clientX, e.clientY),
          e.clientX - e.deltaX,
          e.clientY - e.deltaY,
        );
        apply();
        return;
      }
      const speed = e.ctrlKey ? 0.012 : 0.0016;
      const factor = Math.exp(-e.deltaY * speed);
      cam.current = cameraKeeping(
        cam.current,
        toBoard(e.clientX, e.clientY),
        e.clientX,
        e.clientY,
        1 / factor,
      );
      apply();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [apply, byHand, held, toBoard, cameraKeeping]);

  const hit = (x: number, y: number, attr: string): string | null => {
    const found = document.elementFromPoint(x, y)?.closest(`[${attr}]`);
    return found?.getAttribute(attr) ?? null;
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) {
      if (e.button !== 1 && e.button !== 2) return;
      // The right button (or the wheel's): held, it slides the board; a
      // right click sends what is picked where it was.
      capture(e.currentTarget, e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      action.current = {
        kind: "pan",
        startCam: cam.current,
        at: toBoard(e.clientX, e.clientY),
        moved: false,
        sx: e.clientX,
        sy: e.clientY,
        piece: null,
        order: e.button === 2,
      };
      return;
    }
    capture(e.currentTarget, e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = store.getState();
    const me = s.room.people[s.me];
    const canBoard = mayBuild(staff, me?.perms);
    const canDraw = mayUse("pen", staff, me?.perms);

    if (pointers.current.size === 2) {
      // A second finger: pinch, whatever the tool.
      if (action.current.kind === "point") {
        action.current = { kind: "none" };
        shareCursor(null, true);
      }
      setStroke(null);
      setGhost(null);
      if (action.current.kind === "label") setLabelGhost(null);
      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
      if (held()) {
        action.current = { kind: "none" };
        return;
      }
      action.current = {
        kind: "pinch",
        startCam: cam.current,
        at: toBoard(mid.x, mid.y),
        dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
      };
      byHand();
      return;
    }
    if (pointers.current.size > 2) return;

    const at = toBoard(e.clientX, e.clientY);
    const pan = (piece: string | null = null): Action => ({
      kind: "pan",
      startCam: cam.current,
      at,
      moved: false,
      sx: e.clientX,
      sy: e.clientY,
      piece,
    });

    switch (s.tool) {
      case "move": {
        const labelId = canBoard
          ? hit(e.clientX, e.clientY, "data-label")
          : null;
        const label = labelId
          ? s.room.board.labels.find((l) => l.id === labelId)
          : null;
        if (label) {
          action.current = {
            kind: "label",
            id: label.id,
            offset: { x: label.x - at.x, z: label.z - at.z },
            from: { x: label.x, z: label.z },
            at: { x: label.x, z: label.z },
            sx: e.clientX,
            sy: e.clientY,
            moved: false,
          };
          return;
        }
        const grab = grabAt(s, at, staff);
        if (grab === SCHOOL_CAR || grab === FINISH) {
          const pose =
            grab === SCHOOL_CAR
              ? parkedCar(s.room)
              : { ...s.room.board.finish!, heading: 0 };
          action.current = {
            kind: "drag",
            id: grab,
            offset: { x: pose.x - at.x, z: pose.z - at.z },
            pose,
            blocked: false,
            sx: e.clientX,
            sy: e.clientY,
            moved: false,
          };
          return;
        }
        const id = pieceAt(s, at);
        const piece = id ? s.room.board.pieces.find((p) => p.id === id) : null;
        if (piece && canBoard && !piece.locked) {
          action.current = {
            kind: "drag",
            id: piece.id,
            offset: { x: piece.pose.x - at.x, z: piece.pose.z - at.z },
            pose: piece.pose,
            blocked: false,
            sx: e.clientX,
            sy: e.clientY,
            moved: false,
          };
        } else if (!piece && e.pointerType === "mouse" && !grab && canBoard) {
          action.current = { kind: "box", sx: e.clientX, sy: e.clientY };
        } else {
          action.current = pan(piece?.id ?? null);
        }
        return;
      }
      case "circle":
        if (!canDraw) break;
        action.current = { kind: "circle", centre: at, points: [] };
        return;
      case "pen":
      case "arrow":
        if (!canDraw) break;
        action.current = {
          kind: "draw",
          points: [at],
          arrow: s.tool === "arrow",
        };
        setStroke({ points: [at], arrow: s.tool === "arrow" });
        return;
      case "pointer":
        if (!staff) break;
        action.current = {
          kind: "point",
          t0: performance.now(),
          sx: e.clientX,
          sy: e.clientY,
          at,
        };
        shareCursor(at, true);
        return;
      case "erase":
        action.current = { kind: "erase", gone: new Set() };
        erase(e.clientX, e.clientY);
        return;
      case "label":
        if (!canBoard) break;
        onLabelAt?.(at);
        action.current = { kind: "none" };
        return;
    }
    // Anything this person may not do with the tool: the hand pans.
    action.current = pan();
  };

  const erase = (x: number, y: number) => {
    const current = action.current;
    if (current.kind !== "erase") return;
    const s = store.getState();
    const send = (op: Parameters<typeof s.send>[0]) => s.send(op);
    const at = toBoard(x, y);
    const strokeId = strokeAt(s, at);
    const pieceId = pieceAt(s, at);
    const labelId = hit(x, y, "data-label");
    // The first thing under the finger this person may take off.
    const found = (
      [
        ["ink", strokeId],
        ["piece", pieceId],
        ["label", labelId],
      ] as const
    ).find(([what, id]) => id && mayErase(s, staff, what, id));
    if (!found) return;
    const [what, id] = found;
    if (!id || current.gone.has(id)) return;
    current.gone.add(id);
    const type =
      what === "ink"
        ? "ink.remove"
        : what === "piece"
          ? "piece.remove"
          : "label.remove";
    send({ type: "op", clientOpId: crypto.randomUUID(), op: { type, id } });
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "touch" && action.current.kind !== "point") {
      shareCursor(toBoard(e.clientX, e.clientY));
    }
    if (!pointers.current.has(e.pointerId)) {
      // A mouse over the board: what it would pick, outlined, and a hand.
      if (e.pointerType !== "mouse") return;
      const s = store.getState();
      const over =
        s.tool === "move"
          ? grabAt(s, toBoard(e.clientX, e.clientY), staff)
          : null;
      s.setHovered(over);
      e.currentTarget.style.cursor = cursorFor(s, over);
      return;
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const current = action.current;
    switch (current.kind) {
      case "pinch": {
        const [a, b] = [...pointers.current.values()];
        if (!a || !b) return;
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        cam.current = cameraKeeping(
          current.startCam,
          current.at,
          mid.x,
          mid.y,
          current.dist / dist,
        );
        apply();
        return;
      }
      case "box": {
        const rect = wrap.current?.getBoundingClientRect();
        if (!rect) return;
        const x = Math.min(current.sx, e.clientX) - rect.left;
        const y = Math.min(current.sy, e.clientY) - rect.top;
        setBox({
          x,
          y,
          w: Math.abs(e.clientX - current.sx),
          h: Math.abs(e.clientY - current.sy),
        });
        return;
      }
      case "pan": {
        if (
          !current.moved &&
          Math.hypot(e.clientX - current.sx, e.clientY - current.sy) < TAP
        ) {
          return;
        }
        if (!current.moved) {
          if (held()) {
            action.current = { kind: "none" };
            return;
          }
          byHand();
        }
        current.moved = true;
        cam.current = cameraKeeping(
          current.startCam,
          current.at,
          e.clientX,
          e.clientY,
        );
        apply();
        return;
      }
      case "drag": {
        if (
          !current.moved &&
          Math.hypot(e.clientX - current.sx, e.clientY - current.sy) < TAP
        ) {
          return;
        }
        current.moved = true;
        const at = toBoard(e.clientX, e.clientY);
        const s = store.getState();
        const piece = s.room.board.pieces.find((p) => p.id === current.id);
        const moved = clampToBoard({
          ...current.pose,
          x: at.x + current.offset.x,
          z: at.z + current.offset.z,
        });
        // By the road's rules: in the middle of the lane it is over, facing
        // the way that lane's traffic goes (taken to the other side of the
        // road it turns round); in a bay `freeSpot` parks it squarely.
        const wanted = piece
          ? inLane(piece.kind, moved)
          : current.id === SCHOOL_CAR
            ? inLane("car", moved)
            : moved;
        // Solid: it slides to the nearest room, never onto another piece,
        // and only on the road. The school car as a car (nothing drives
        // it); the finish is paint, on the road.
        const spot = piece
          ? roomFor(s, piece.kind, piece.model, wanted, piece.id)
          : current.id === SCHOOL_CAR
            ? freeSpot(s.room.board, "car", undefined, wanted)
            : pointOnRoad(wanted.x, wanted.z)
              ? wanted
              : null;
        current.pose = spot ?? wanted;
        current.blocked = spot === null;
        setGhost({
          id: current.id,
          pose: current.pose,
          blocked: current.blocked,
        });
        return;
      }
      case "label": {
        if (
          !current.moved &&
          Math.hypot(e.clientX - current.sx, e.clientY - current.sy) < TAP
        ) {
          return;
        }
        current.moved = true;
        const at = toBoard(e.clientX, e.clientY);
        current.at = clampToBoard({
          x: at.x + current.offset.x,
          z: at.z + current.offset.z,
        });
        // Moved on this screen only until it is let go.
        setLabelGhost({ id: current.id, at: current.at });
        return;
      }
      case "circle": {
        current.points = ring(current.centre, toBoard(e.clientX, e.clientY));
        setStroke({ points: current.points, arrow: false });
        return;
      }
      case "draw": {
        const at = toBoard(e.clientX, e.clientY);
        const last = current.points.at(-1);
        if (last && Math.hypot(at.x - last.x, at.z - last.z) < 0.15) return;
        current.points.push(at);
        setStroke({ points: [...current.points], arrow: current.arrow });
        return;
      }
      case "point":
        shareCursor(toBoard(e.clientX, e.clientY));
        return;
      case "erase":
        erase(e.clientX, e.clientY);
        return;
      case "none":
        return;
    }
  };

  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const s = store.getState();
    const current = action.current;
    if (current.kind === "pinch") {
      // One finger left: it pans from here.
      const [left] = [...pointers.current.values()];
      action.current = left
        ? {
            kind: "pan",
            startCam: cam.current,
            at: toBoard(left.x, left.y),
            moved: true,
            sx: left.x,
            sy: left.y,
            piece: null,
          }
        : { kind: "none" };
      return;
    }
    if (pointers.current.size > 0) return;
    switch (current.kind) {
      case "pan":
        if (current.moved) break;
        if (current.order) {
          // A right click: what is picked goes there.
          if (staff || mayBuild(staff, s.room.people[s.me]?.perms)) {
            orderTo(s, toBoard(e.clientX, e.clientY), staff);
          }
          break;
        }
        // A tap on a piece with the move tool picks it (or lets it go).
        s.select(current.piece);
        if (current.piece) sfx("pick");
        break;
      case "box": {
        setBox(null);
        const far = Math.hypot(e.clientX - current.sx, e.clientY - current.sy);
        if (far < TAP) {
          // A click on the empty board lets go of what was picked.
          s.select(null);
          break;
        }
        const corners = [
          toBoard(current.sx, current.sy),
          toBoard(e.clientX, current.sy),
          toBoard(e.clientX, e.clientY),
          toBoard(current.sx, e.clientY),
        ];
        const ids = s.room.board.pieces
          .filter((p) => inside(corners, p.pose))
          .map((p) => p.id);
        s.setGroup(ids);
        if (ids.length) sfx("pick");
        break;
      }
      case "drag":
        if (current.moved && current.blocked) {
          const piece = s.room.board.pieces.find((p) => p.id === current.id);
          if (piece) refuseAt(piece.kind, piece.model, current.pose);
          else refuseAt("driven", undefined, current.pose);
        } else if (current.moved) {
          s.send({
            type: "op",
            clientOpId: crypto.randomUUID(),
            // The car placed is the start: the next drive begins there.
            op:
              current.id === SCHOOL_CAR
                ? { type: "start.set", pose: current.pose }
                : current.id === FINISH
                  ? {
                      type: "finish.set",
                      point: { x: current.pose.x, z: current.pose.z },
                    }
                  : { type: "piece.move", id: current.id, pose: current.pose },
          });
          sfx("place");
        } else {
          s.select(s.selected === current.id ? null : current.id);
        }
        setGhost(null);
        break;
      case "label":
        if (current.moved) {
          s.send({
            type: "op",
            clientOpId: crypto.randomUUID(),
            op: {
              type: "label.move",
              id: current.id,
              x: current.at.x,
              z: current.at.z,
            },
          });
        }
        // Held until the class's copy arrives, so it does not jump back.
        setTimeout(() => setLabelGhost(null), 400);
        break;
      case "draw":
      case "circle": {
        const raw = current.points;
        // A circle's points are already spaced; a hand's are thinned.
        const points =
          current.kind === "circle"
            ? raw.flatMap((p) => [p.x, p.z])
            : thinStroke(raw);
        if (points.length >= 4) {
          s.send({
            type: "op",
            clientOpId: crypto.randomUUID(),
            op: {
              type: "ink.add",
              stroke: {
                colour: s.ink,
                width: s.width,
                points: points.slice(0, MAX_STROKE_POINTS * 2),
                arrow: current.kind === "draw" && current.arrow,
              },
            },
          });
        }
        setStroke(null);
        break;
      }
      case "point": {
        // A quick tap with the Pointer: a ping where everyone looks.
        const quick =
          performance.now() - current.t0 < PING_TAP &&
          Math.hypot(e.clientX - current.sx, e.clientY - current.sy) < TAP;
        if (quick) {
          s.send({ type: "ping", x: current.at.x, z: current.at.z });
          sfx("pick");
        }
        break;
      }
      default:
        break;
    }
    action.current = { kind: "none" };
    // The laser goes back to a plain cursor (a finger's leaves the board).
    if (current.kind === "point") {
      shareCursor(
        e.pointerType === "mouse" ? toBoard(e.clientX, e.clientY) : null,
        true,
      );
    }
  };

  // ---- dragging from a menu onto the board (`@dnd-kit/core`; the drag
  // context is the screen's, `board-drag.tsx`, so a sidebar outside the
  // board can hold pieces too) ----
  const dragging = useClass((s) => s.dragging);
  const pieceColour = useClass((s) => s.pieceColour);
  const [drop, setDrop] = useState<{
    kind: PieceKind;
    colour: string;
    model: BoardCarId;
    pose: Pose2;
    blocked: boolean;
  } | null>(null);
  // Held over the board where it cannot go: why, beside the piece.
  const [why, setWhy] = useState<string | null>(null);

  /** The board point under a client point, if it is over the board. */
  const overBoard = (x: number, y: number): Point | null => {
    const rect = surface.current?.getBoundingClientRect();
    if (!rect) return null;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      return null;
    }
    return clampToBoard(toBoard(x, y));
  };

  const onDragMove = (e: DragMoveEvent) => {
    const item = e.active.data.current as DragItem | undefined;
    const { x, y } = dragPoint(e);
    // Over the board the camera leans in toward the held piece; it stays
    // where it leaned to, and leans no further on the way back out.
    if (item && overBoard(x, y)) {
      if (!placing.current) {
        byHand();
        const span = Math.max(cam.current.w, cam.current.h);
        placing.current = {
          x,
          y,
          span: Math.max(PLACE_NEAREST, Math.min(span, span * PLACE_ZOOM)),
        };
      } else {
        placing.current = { ...placing.current, x, y };
      }
    } else if (placing.current) {
      // Off the board: hold still until it comes back.
      placing.current = {
        ...placing.current,
        span: Math.max(cam.current.w, cam.current.h),
      };
    }
    const s = store.getState();
    if (item && !("kind" in item)) {
      // The start or the finish: no piece to show, only whether it fits.
      const mark = overBoard(x, y);
      const pose = mark
        ? { x: mark.x, z: mark.z, heading: headingAt(mark.x, mark.z) }
        : null;
      const fits = !pose
        ? true
        : item.mark === "start"
          ? freeSpot(s.room.board, "car", undefined, inLane("car", pose)) !==
            null
          : pointOnRoad(pose.x, pose.z);
      setWhy(pose && !fits ? whyNot("driven", undefined, pose) : null);
      setDrop(null);
      return;
    }
    const at = item ? overBoard(x, y) : null;
    if (!item || !at) {
      setDrop(null);
      setWhy(null);
      return;
    }
    const model = item.model ?? s.pieceModel;
    const wanted = inLane(item.kind, {
      x: at.x,
      z: at.z,
      heading: headingAt(at.x, at.z),
    });
    const spot = roomFor(s, item.kind, model, wanted);
    setDrop({
      kind: item.kind,
      colour: colourFor(item.kind, s.pieceColour),
      model,
      pose: spot ?? wanted,
      blocked: spot === null,
    });
    setWhy(spot === null ? whyNot(item.kind, model, wanted) : null);
  };

  const onDragEnd = (e: DragEndEvent) => {
    const s = store.getState();
    const item = e.active.data.current as DragItem | undefined;
    const { x, y } = dragPoint(e);
    const at = overBoard(x, y);
    setDrop(null);
    setWhy(null);
    placing.current = null;
    s.setDragging(null);
    if (!item || !at) return;
    const pose = { x: at.x, z: at.z, heading: headingAt(at.x, at.z) };
    let op;
    if ("kind" in item) {
      const spot = roomFor(
        s,
        item.kind,
        item.model ?? s.pieceModel,
        inLane(item.kind, pose),
      );
      if (!spot) {
        refuseAt(item.kind, item.model ?? s.pieceModel, pose);
        return;
      }
      op = addOp(s, item.kind, spot, item.model);
    } else if (item.mark === "start") {
      const spot = freeSpot(
        s.room.board,
        "car",
        undefined,
        inLane("car", pose),
      );
      if (!spot) {
        refuseAt("driven", undefined, pose);
        return;
      }
      op = { type: "start.set", pose: spot } as const;
    } else {
      if (!pointOnRoad(at.x, at.z)) {
        refuseAt("driven", undefined, pose);
        return;
      }
      op = { type: "finish.set", point: at } as const;
    }
    s.send({ type: "op", clientOpId: crypto.randomUUID(), op });
    sfx("place");
  };

  useDndMonitor({
    onDragMove,
    onDragEnd,
    onDragCancel: () => {
      setDrop(null);
      setWhy(null);
      placing.current = null;
    },
  });

  return (
    <>
      <div
        ref={wrap}
        className={cn(
          // The classroom's own colour (`ROOM_COLOUR`), while the table comes.
          "relative overflow-hidden rounded-2xl bg-ink-600 select-none",
          className,
        )}
      >
        {/* The board's surface: every pointer on the table lands here (the
          canvas takes none), the overlays beside it keep their own. */}
        <div
          ref={surface}
          role="img"
          aria-label="The Model Town Board"
          // Its own stacking: labels drawn on the table stay under the
          // cards and bars laid over the board.
          className="absolute inset-0 isolate touch-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerLeave={(e) => {
            store.getState().setHovered(null);
            e.currentTarget.style.cursor = "";
            if (!pointers.current.size) shareCursor(null);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <ClassTable
            view={view}
            school={school}
            tier={tier}
            ghost={ghost}
            stroke={stroke}
            labelGhost={labelGhost}
            drop={drop}
            onReady={onReady}
          />
        </div>
        {box ? (
          <div
            aria-hidden
            className="pointer-events-none absolute border border-route-cyan bg-route-cyan/10"
            style={{
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
            }}
          />
        ) : null}
        {children}
      </div>
      {/* Under the finger while it is off the board; over the board, the
          piece itself shows on the table where it will land. */}
      <DragOverlay dropAnimation={null}>
        {why ? (
          <span className="pointer-events-none inline-flex items-center gap-1.5 rounded-[4px] bg-[#0d0f13]/90 px-2 py-1 text-xs font-semibold whitespace-nowrap text-rush shadow-lg ring-1 ring-rush/60">
            <Icon icon={NoIcon} size={14} />
            {why}
          </span>
        ) : dragging && !drop ? (
          <div className="pointer-events-none grid size-14 place-items-center rounded-[6px] bg-[#0d0f13]/90 text-ink shadow-lg ring-1 ring-white/15">
            {"kind" in dragging ? (
              <PieceIcon
                kind={dragging.kind}
                colour={pieceColour}
                className="size-10"
              />
            ) : (
              <Icon
                icon={dragging.mark === "start" ? PinIcon : FinishIcon}
                size={24}
              />
            )}
          </div>
        ) : null}
      </DragOverlay>
    </>
  );
}
