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
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { Sponsor } from "@workspace/board-3d/school";
import type { BoardCarId } from "@workspace/board-core/cars";
import {
  clampToBoard,
  MAX_STROKE_POINTS,
  type PieceKind,
  type Point,
  type Pose2,
} from "@workspace/live-protocol/board";
import {
  freeSpot,
  isVehicle,
  pieceSize,
} from "@workspace/live-protocol/footprint";
import type { Camera } from "@workspace/live-protocol/room";
import { cn } from "@workspace/ui/lib/utils";
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import {
  distanceToStroke,
  easeCamera,
  headingAt,
  PEN_METRES,
  ROUNDABOUT,
  sameCamera,
  thinStroke,
  zoomAt,
} from "~/lib/class/board-view";
import { groundAt, keeping, TILT } from "~/lib/class/camera-3d";
import { capture } from "~/lib/class/capture";
import { boxesTouch } from "~/lib/class/contact";
import {
  type ClassStore,
  type DragItem,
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
/** The host's camera goes to the class this often at most. */
const CAMERA_EVERY = 250;
const POINTER_EVERY = 33;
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

const NO_ROOM = "No room there: something is in the way.";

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
    }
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
  | { kind: "point"; sentAt: number }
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
  const tilt = useRef(store.getState().tilted ? TILT : 0);
  const view = useRef<ViewRefs>({ cam, tilt, aspect }).current;
  const redraw = useRef<(() => void) | null>(null);
  const [tier] = useState(tierOfScreen);
  const [labelGhost, setLabelGhost] = useState<{
    id: string;
    at: Point;
  } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const action = useRef<Action>({ kind: "none" });
  const focusUntil = useRef(0);
  const [stroke, setStroke] = useState<{
    points: Point[];
    arrow: boolean;
  } | null>(null);
  const [ghost, setGhost] = useState<{
    id: string;
    pose: Pose2;
    blocked: boolean;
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
      return groundAt(cam.current, aspect.current, tilt.current, fx, fy);
    },
    [fractionOf],
  );

  /** The camera that keeps board point `at` under client point (x, y). */
  const cameraKeeping = useCallback(
    (start: Camera, at: Point, x: number, y: number, scale = 1): Camera => {
      const { fx, fy } = fractionOf(x, y);
      return keeping(start, at, fx, fy, aspect.current, tilt.current, scale);
    },
    [fractionOf],
  );

  /** Moved by hand: a learner stops following. */
  const byHand = useCallback(() => {
    target.current = null;
    const s = store.getState();
    if (s.follow !== "free") s.setFollow("free");
  }, [store]);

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
        };
        focusUntil.current = now + FOCUS_HOLD;
        if (!staff && s.follow === "free") s.setFollow("instructor");
      }
      const car = s.localCar ?? s.room.car;
      const busy =
        action.current.kind === "pan" || action.current.kind === "pinch";
      if (!busy) {
        if (s.follow === "car" && car) {
          const span = Math.min(cam.current.w, cam.current.h, CAR_SPAN);
          target.current = { x: car.x, z: car.z, w: span, h: span };
        } else if (
          !staff &&
          s.follow === "instructor" &&
          now > focusUntil.current
        ) {
          target.current = s.room.camera ?? ROUNDABOUT;
        }
      }
      const lean = s.tilted ? TILT : 0;
      if (Math.abs(tilt.current - lean) > 0.002) {
        tilt.current += (lean - tilt.current) * 0.18;
        if (Math.abs(tilt.current - lean) <= 0.002) tilt.current = lean;
        apply();
      }
      const goal = target.current;
      if (goal && !busy) {
        const next = easeCamera(
          cam.current,
          goal,
          s.follow === "car" ? 0.25 : 0.16,
        );
        cam.current = sameCamera(next, goal, 0.02) ? goal : next;
        if (cam.current === goal && s.follow === "free") target.current = null;
        apply();
      }
      if (staff && now - sentAt > CAMERA_EVERY) {
        if (!sent || !sameCamera(sent, cam.current, 0.3)) {
          sent = cam.current;
          sentAt = now;
          s.send({ type: "camera", camera: cam.current });
        }
      }
      frame = requestAnimationFrame(loop);
    };
    apply();
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [store, staff, apply]);

  // Buttons outside the board: zoom, go somewhere, "Look here".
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
              },
            },
          });
          return;
        }
        byHand();
        if (request.kind === "zoom") {
          cam.current = zoomAt(cam.current, request.factor, cam.current);
          apply();
        } else {
          target.current = request.camera;
        }
      }),
    [store, apply, byHand],
  );

  // The wheel (and a trackpad's pinch) zooms where the pointer is.
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      byHand();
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
  }, [apply, byHand, toBoard, cameraKeeping]);

  const hit = (x: number, y: number, attr: string): string | null => {
    const found = document.elementFromPoint(x, y)?.closest(`[${attr}]`);
    return found?.getAttribute(attr) ?? null;
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    capture(e.currentTarget, e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = store.getState();
    const me = s.room.people[s.me];
    const canBoard = mayUse("piece", staff, me?.perms);
    const canDraw = mayUse("pen", staff, me?.perms);

    if (pointers.current.size === 2) {
      // A second finger: pinch, whatever the tool.
      if (action.current.kind === "point")
        s.send({ type: "pointer", at: null });
      setStroke(null);
      setGhost(null);
      if (action.current.kind === "label") setLabelGhost(null);
      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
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
        action.current = { kind: "point", sentAt: performance.now() };
        s.send({ type: "pointer", at });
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
      case "piece": {
        if (!canBoard) break;
        action.current = { kind: "none" };
        const spot = roomFor(s, s.piece, s.pieceModel, {
          x: at.x,
          z: at.z,
          heading: headingAt(at.x, at.z),
        });
        if (!spot) {
          toast(NO_ROOM, { id: "no-room" });
          return;
        }
        s.send({
          type: "op",
          clientOpId: crypto.randomUUID(),
          op: addOp(s, s.piece, spot),
        });
        return;
      }
      case "start":
        if (!staff) break;
        s.send({
          type: "op",
          clientOpId: crypto.randomUUID(),
          op: {
            type: "start.set",
            pose: { x: at.x, z: at.z, heading: headingAt(at.x, at.z) },
          },
        });
        s.setTool("move");
        action.current = { kind: "none" };
        return;
      case "finish":
        if (!staff) break;
        s.send({
          type: "op",
          clientOpId: crypto.randomUUID(),
          op: { type: "finish.set", point: at },
        });
        s.setTool("move");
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
    if (!pointers.current.has(e.pointerId)) return;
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
      case "pan": {
        if (
          !current.moved &&
          Math.hypot(e.clientX - current.sx, e.clientY - current.sy) < TAP
        ) {
          return;
        }
        if (!current.moved) byHand();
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
        const wanted = clampToBoard({
          ...current.pose,
          x: at.x + current.offset.x,
          z: at.z + current.offset.z,
        });
        // Solid: it slides to the nearest room, never onto another piece.
        const spot = piece
          ? roomFor(s, piece.kind, piece.model, wanted, piece.id)
          : wanted;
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
      case "point": {
        const now = performance.now();
        if (now - current.sentAt < POINTER_EVERY) return;
        current.sentAt = now;
        store
          .getState()
          .send({ type: "pointer", at: toBoard(e.clientX, e.clientY) });
        return;
      }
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
        // A tap on a piece with the move tool picks it (or lets it go).
        if (!current.moved) s.select(current.piece);
        break;
      case "drag":
        if (current.moved && current.blocked) {
          toast(NO_ROOM, { id: "no-room" });
        } else if (current.moved) {
          s.send({
            type: "op",
            clientOpId: crypto.randomUUID(),
            op: { type: "piece.move", id: current.id, pose: current.pose },
          });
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
      case "point":
        s.send({ type: "pointer", at: null });
        break;
      default:
        break;
    }
    action.current = { kind: "none" };
  };

  // ---- dragging from the menu onto the board (`@dnd-kit/core`) ----
  const sensors = useSensors(
    // A tap still chooses; a drag starts once the finger has moved.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const dragging = useClass((s) => s.dragging);
  const pieceColour = useClass((s) => s.pieceColour);
  const [drop, setDrop] = useState<{
    kind: PieceKind;
    colour: string;
    model: BoardCarId;
    pose: Pose2;
    blocked: boolean;
  } | null>(null);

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
    const at = item && "kind" in item ? overBoard(x, y) : null;
    if (!item || !("kind" in item) || !at) {
      setDrop(null);
      return;
    }
    const s = store.getState();
    const model = item.model ?? s.pieceModel;
    const wanted = { x: at.x, z: at.z, heading: headingAt(at.x, at.z) };
    const spot = roomFor(s, item.kind, model, wanted);
    setDrop({
      kind: item.kind,
      colour: colourFor(item.kind, s.pieceColour),
      model,
      pose: spot ?? wanted,
      blocked: spot === null,
    });
  };

  const onDragEnd = (e: DragEndEvent) => {
    const s = store.getState();
    const item = e.active.data.current as DragItem | undefined;
    const { x, y } = dragPoint(e);
    const at = overBoard(x, y);
    setDrop(null);
    s.setDragging(null);
    if (!item || !at) return;
    const pose = { x: at.x, z: at.z, heading: headingAt(at.x, at.z) };
    let op;
    if ("kind" in item) {
      const spot = roomFor(s, item.kind, item.model ?? s.pieceModel, pose);
      if (!spot) {
        toast(NO_ROOM, { id: "no-room" });
        return;
      }
      op = addOp(s, item.kind, spot, item.model);
    } else {
      op =
        item.mark === "start"
          ? ({ type: "start.set", pose } as const)
          : ({ type: "finish.set", point: at } as const);
    }
    s.send({ type: "op", clientOpId: crypto.randomUUID(), op });
  };

  return (
    <DndContext
      sensors={sensors}
      autoScroll={false}
      onDragStart={(e) =>
        store
          .getState()
          .setDragging((e.active.data.current as DragItem | undefined) ?? null)
      }
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setDrop(null);
        store.getState().setDragging(null);
      }}
    >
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
          className="absolute inset-0 touch-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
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
        {children}
      </div>
      {/* Under the finger while it is off the board; over the board, the
          piece itself shows on the table where it will land. */}
      <DragOverlay dropAnimation={null}>
        {dragging && !drop ? (
          <div className="pointer-events-none grid size-14 place-items-center rounded-2xl bg-paper/95 shadow-lg ring-1 ring-ink/10">
            {"kind" in dragging ? (
              <PieceIcon
                kind={dragging.kind}
                colour={pieceColour}
                className="size-10"
              />
            ) : (
              <span className="text-xs font-semibold text-ink">
                {dragging.mark === "start" ? "Start" : "Finish"}
              </span>
            )}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
