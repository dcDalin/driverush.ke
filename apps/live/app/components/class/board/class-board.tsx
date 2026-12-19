/**
 * The class's board on one screen (docs/live/classroom.md, The board): the
 * Model Town Board from `@workspace/board-core` with the class drawn over
 * it, a camera that pans and zooms (drag, pinch, the wheel), and the tool
 * in hand (move pieces, draw, point, label, place, rub out).
 *
 * The camera is a box of board kept in a ref and written straight to the
 * SVG's viewBox, so moving it redraws nothing in React. The host's camera
 * is sent to the class a few times a second; a learner's follows it, or
 * the car, or their own hand.
 */
import type { Point, Pose2 } from "@workspace/live-protocol/board";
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

import {
  clampCamera,
  easeCamera,
  fitBox,
  headingAt,
  MAX_SPAN,
  MIN_SPAN,
  ROUNDABOUT,
  sameCamera,
  thinStroke,
  viewBoxAttr,
  zoomAt,
} from "~/lib/class/board-view";
import { useClassStore } from "~/lib/class/store";

import {
  BoardArt,
  CarLayer,
  FaultsLayer,
  InkLayer,
  LabelsLayer,
  LiveStroke,
  MarksLayer,
  PiecesLayer,
  PointerLayer,
} from "./layers";

/** How close the camera follows a car. */
const CAR_SPAN = 48;
/** The host's camera goes to the class this often at most. */
const CAMERA_EVERY = 250;
const POINTER_EVERY = 33;
/** After "Look here", the instructor's old camera is ignored this long. */
const FOCUS_HOLD = 1500;
/** A press that moves less than this (px) is a tap. */
const TAP = 6;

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
      sx: number;
      sy: number;
      moved: boolean;
    }
  | { kind: "draw"; points: Point[]; arrow: boolean }
  | { kind: "point"; sentAt: number }
  | { kind: "erase"; gone: Set<string> }
  | { kind: "none" };

export function ClassBoard({
  staff,
  className,
  children,
  onLabelAt,
}: {
  staff: boolean;
  className?: string;
  /** Overlays drawn over the board (HTML, in screen space). */
  children?: ReactNode;
  /** The label tool was used here: ask for the words. */
  onLabelAt?: (at: Point) => void;
}) {
  const store = useClassStore();
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const cam = useRef<Camera>(ROUNDABOUT);
  const target = useRef<Camera | null>(null);
  const aspect = useRef(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const action = useRef<Action>({ kind: "none" });
  const focusUntil = useRef(0);
  const [stroke, setStroke] = useState<{
    points: Point[];
    arrow: boolean;
  } | null>(null);
  const [ghost, setGhost] = useState<{ id: string; pose: Pose2 } | null>(null);

  const apply = useCallback(() => {
    const el = svg.current;
    if (!el) return;
    const view = fitBox(cam.current, aspect.current);
    el.setAttribute("viewBox", viewBoxAttr(view));
    el.style.setProperty("--u", String(view.w / Math.max(1, el.clientWidth)));
  }, []);

  /** A client point (px) as a board point (metres). */
  const toBoard = useCallback((x: number, y: number): Point => {
    const el = svg.current;
    const ctm = el?.getScreenCTM();
    if (!el || !ctm) return { x: 0, z: 0 };
    const p = new DOMPoint(x, y).matrixTransform(ctm.inverse());
    return { x: p.x, z: p.y };
  }, []);

  /** The camera that keeps board point `at` under client point (x, y). */
  const cameraKeeping = useCallback(
    (start: Camera, at: Point, x: number, y: number, scale = 1): Camera => {
      const el = svg.current;
      if (!el) return start;
      const rect = el.getBoundingClientRect();
      const span = Math.max(start.w, start.h) * scale;
      const s =
        Math.min(MAX_SPAN, Math.max(MIN_SPAN, span)) /
        Math.max(start.w, start.h);
      const sized = { ...start, w: start.w * s, h: start.h * s };
      const view = fitBox(sized, aspect.current);
      const fx = (x - rect.left) / Math.max(1, rect.width);
      const fz = (y - rect.top) / Math.max(1, rect.height);
      return clampCamera({
        ...sized,
        x: at.x - fx * view.w + view.w / 2,
        z: at.z - fz * view.h + view.h / 2,
      });
    },
    [],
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
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      byHand();
      const speed = e.ctrlKey ? 0.012 : 0.0016;
      const factor = Math.exp(-e.deltaY * speed);
      cam.current = zoomAt(cam.current, factor, toBoard(e.clientX, e.clientY));
      apply();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [apply, byHand, toBoard]);

  const hit = (x: number, y: number, attr: string): string | null => {
    const found = document.elementFromPoint(x, y)?.closest(`[${attr}]`);
    return found?.getAttribute(attr) ?? null;
  };

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = store.getState();
    const me = s.room.people[s.me];
    const canBoard = staff || Boolean(me?.perms.board);
    const canDraw = staff || Boolean(me?.perms.draw);

    if (pointers.current.size === 2) {
      // A second finger: pinch, whatever the tool.
      if (action.current.kind === "point")
        s.send({ type: "pointer", at: null });
      setStroke(null);
      setGhost(null);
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
        const id = hit(e.clientX, e.clientY, "data-piece");
        const piece = id ? s.room.board.pieces.find((p) => p.id === id) : null;
        if (piece && canBoard && !piece.locked) {
          action.current = {
            kind: "drag",
            id: piece.id,
            offset: { x: piece.pose.x - at.x, z: piece.pose.z - at.z },
            pose: piece.pose,
            sx: e.clientX,
            sy: e.clientY,
            moved: false,
          };
        } else {
          action.current = pan(piece?.id ?? null);
        }
        return;
      }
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
      case "piece":
        if (!canBoard) break;
        s.send({
          type: "op",
          clientOpId: crypto.randomUUID(),
          op: {
            type: "piece.add",
            kind: s.piece,
            colour: s.piece === "car" ? "blue" : "plain",
            pose: { x: at.x, z: at.z, heading: headingAt(at.x, at.z) },
          },
        });
        action.current = { kind: "none" };
        return;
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
    const strokeId = hit(x, y, "data-stroke");
    const pieceId = hit(x, y, "data-piece");
    const labelId = hit(x, y, "data-label");
    const id = strokeId ?? pieceId ?? labelId;
    if (!id || current.gone.has(id)) return;
    current.gone.add(id);
    const type = strokeId
      ? "ink.remove"
      : pieceId
        ? "piece.remove"
        : "label.remove";
    send({ type: "op", clientOpId: crypto.randomUUID(), op: { type, id } });
  };

  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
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
        current.pose = {
          ...current.pose,
          x: at.x + current.offset.x,
          z: at.z + current.offset.z,
        };
        setGhost({ id: current.id, pose: current.pose });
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

  const onUp = (e: ReactPointerEvent<SVGSVGElement>) => {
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
        if (current.moved) {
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
      case "draw": {
        const points = thinStroke(current.points);
        if (points.length >= 4) {
          s.send({
            type: "op",
            clientOpId: crypto.randomUUID(),
            op: {
              type: "ink.add",
              stroke: { colour: s.ink, width: 2, points, arrow: current.arrow },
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

  return (
    <div
      ref={wrap}
      className={cn(
        // The board's own grass (`full-board.ts`), so past its edge looks the same.
        "relative overflow-hidden rounded-2xl bg-[#1e8449] select-none",
        className,
      )}
    >
      <svg
        ref={svg}
        role="img"
        aria-label="The Model Town Board"
        className="absolute inset-0 size-full touch-none"
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <BoardArt />
        <MarksLayer />
        <InkLayer />
        <PiecesLayer ghost={ghost} />
        <LiveStroke
          points={stroke?.points ?? null}
          arrow={stroke?.arrow ?? false}
        />
        <CarLayer />
        <LabelsLayer />
        <FaultsLayer />
        <PointerLayer />
      </svg>
      {children}
    </div>
  );
}
