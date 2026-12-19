/**
 * `<BoardView>`: the camera over the table. The view is fixed to the side the
 * learner stands at and never turns. It closes in on the car while it moves
 * and backs off when it stops: right out to the whole table on a wide screen,
 * part of the way on a phone.
 *
 * drei's `CameraControls` is the camera's one writer:
 *  - the drive's own view (the "rig" below, owner-tuned numbers kept as they
 *    were), the opening turn round the car (`showcase.ts`), the idle reel
 *    of shots of it when the board is left alone (`idle-reel.ts`), a lesson's shot
 *    (`director.ts`) and a promo film's (`__filmCam`) are worked out each
 *    frame and handed to it with `setLookAt`, a per-frame pose set whole;
 *  - the learner's own look round is the controls' own: one finger slides,
 *    two fingers pinch and slide, the wheel zooms, rotation is off so "up"
 *    stays away from you. A slide or zoom is a look round the table; a push
 *    of the stick ends it (`endLook`), and the view glides back to the drive.
 *    Zooming while the car moves only sets how close the drive closes in;
 *  - the zoom buttons, a look at the finish and "Show the whole table" ask
 *    (`stage.ts`, `cam.ask`), and the controls glide there (`setLookAt` with
 *    a transition; "the whole table" is the drive's own widest view, at its
 *    slant: drei's `fitToBox` would square the camera to the table, straight
 *    down, and the owner bans a flat top-down board).
 *
 * The diorama (owner, 2026-12-04: "all matters cameras, be creative"): the
 * whole table drawn with no perspective, from 35 degrees up at the seat's
 * side (never straight down), by a drei `<OrthographicCamera>` framed with
 * `fitToSphere` (which keeps the slant). Switching glides the perspective view out first, so the swap
 * does not pop.
 *
 * A bump shakes the view a little (drei `CameraShake`).
 *
 * Frame order (negative priorities only): the camera is placed at -2, the
 * controls apply it at -1 (drei's own), and the shadow fit and the screen
 * positions the page draws over the table are read at -0.5, once the camera
 * has moved.
 */
import {
  CameraControls,
  CameraControlsImpl,
  CameraShake,
  OrthographicCamera,
  PerspectiveCamera,
  type ShakeController,
} from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import {
  BOARD_H,
  BOARD_W,
  clamp,
  CX,
  CZ,
  DEG,
  ease,
  FRAME,
  lerp,
  MARGIN,
  SHADOW_REACH,
  SHADOW_STEPS,
  SUN_OFFSET,
  SUN_RIGHT,
  SUN_UP,
  TABLE_BOX,
  VFOV,
} from "@workspace/board-3d/table/shared";
import { type BoardChallenge } from "@workspace/board-core/challenges";
import { BOUNDS } from "@workspace/board-core/full-board";
import { dirOf } from "@workspace/board-core/geometry";
import type { Pose } from "@workspace/board-core/network";
import { damp3 } from "maath/easing";
import * as React from "react";
import * as THREE from "three";

import { directorFrame } from "~/lib/board/director";
import { planReel, type ReelPose, reelPose } from "~/lib/board/idle-reel";
import { type Seat, STICK_DEADZONE } from "~/lib/board/joystick";
import { takeOpeningTurn } from "~/lib/board/opening-turn";
import { car, hasMoved, shown, stick, view } from "~/lib/board/runtime";
import {
  IDLE_AFTER,
  IDLE_EXIT,
  nearing,
  SHOW_TOTAL,
  showcaseCamera,
  showcasePose,
  skipTo,
} from "~/lib/board/showcase";
import {
  asDriveSpan,
  blockSpots,
  cam,
  endLook,
  finish,
  fitTable,
  followCar,
  marks,
  picks,
  RING_AIM,
  RING_VIEW,
  ringPull,
} from "~/lib/board/stage";

import { FENCE_H, type Goal } from "./marks";

const { ACTION } = CameraControlsImpl;

/** Where the camera sits round the table for each seat, as a compass angle. */
const SEAT_ANGLE: Record<Seat, number> = {
  south: 0,
  west: -Math.PI / 2,
  north: Math.PI,
  east: Math.PI / 2,
};
/** The direction "away from me" on the table, for each seat. */
const AWAY: Record<Seat, { x: number; z: number }> = {
  south: { x: 0, z: -1 },
  west: { x: 1, z: 0 },
  north: { x: 0, z: 1 },
  east: { x: -1, z: 0 },
};

const TILT_OUT = 47 * DEG;
const TILT_IN = 40 * DEG;
/** The diorama looks down at the table this steeply: low, never top-down. */
const DIORAMA_TILT = 35 * DEG;
/** Metres of board across the screen when closed in on the car, on a phone. */
const SPAN_IN = 23;
/** And when backed off on a phone, which shows only part of the table. */
const SPAN_PART = 64;
/** Faster than this and the view closes in. */
const MOVING = 0.8;
/** How long after stopping before it backs off, so a pause doesn't pump it. */
const LINGER = 2;
/** How far in the view waits on a phone before the car first moves, 0 to 1. */
const START_CLOSE = 0.55;
/** The joystick's pad and the task card, in pixels: the car is held between them. */
const PAD_PX = 232;
const HUD_PX = 150;
/** The examiner's card is taller than the joystick. */
const SHEET_SHARE = 0.64;
const SHEET_HUD_PX = 60;
/** Backing up, the view closes in this much further: a bay is a tight fit. */
const REVERSE_CLOSER = 0.72;
/** Shadow reach round the car during the opening close-up, in metres. */
const CLOSE_UP_SHADOW = 10;
/** The opening look rests on the finish this long, then slides to the car. */
const SWEEP_HOLD = 0.6;
const SWEEP_MOVE = 1.2;
/** A finish this close to the car is already in view: no look is needed. */
const SWEEP_FROM = 25;
/** How long the perspective view glides out before the diorama takes over. */
const DIORAMA_GLIDE = 0.6;

/** The table's frame, which the opening close-up looks over (showcase.ts). */
const SHOWCASE_FRAME = {
  x0: BOUNDS.x0 - FRAME,
  x1: BOUNDS.x1 + FRAME,
  z0: BOUNDS.z0 - FRAME,
  z1: BOUNDS.z1 + FRAME,
  top: 2.2,
};
/** Where the learner may look round: the board, and a little beyond it. */
/** The whole table as a sphere, for the diorama's framing. */
const TABLE_SPHERE = TABLE_BOX.getBoundingSphere(new THREE.Sphere());
const LOOK_BOX = new THREE.Box3(
  new THREE.Vector3(BOUNDS.x0, -10, BOUNDS.z0),
  new THREE.Vector3(BOUNDS.x1, 10, BOUNDS.z1),
);

type Rig = {
  /** How far back the camera is. */
  dist: number;
  zoom: number;
  linger: number;
  x: number;
  z: number;
  snappedFor: number;
  seat: Seat | null;
  /** 1 looking past the nose, -1 past the tail, eased between the two. */
  look: number;
  /** 0 to 1 as the view closes in further for reversing. */
  tight: number;
  /** 0 to 1 as the view draws out to show the whole roundabout. */
  ring: number;
  /** Coming back from the learner's own view: ease, don't jump. */
  returning: boolean;
  /** How closed in the view is drawn, 0 to 1: it sets the slant. */
  near: number;
  /** Seconds left of the opening look at the finish. */
  intro: number;
  /** Seconds left of the opening close-up round the car (showcase.ts). */
  show: number;
  /** Seconds the board has been left alone (the idle loop waits for it). */
  quiet: number;
  /** Seconds into the idle loop, or -1 when it is off. */
  idle: number;
  /** Seconds left of the glide back to the seat when the learner acts. */
  idleExit: number;
  /** The idle reel's shots, drawn when the board is left alone. */
  reel: ReturnType<typeof planReel> | null;
  /** Where the idle reel had the camera last frame (and when the learner acted). */
  idleFrom: ReelPose | null;
};

/** What the frame shares with the rest of the table, each frame. */
export type ViewFrame = {
  /** A route playing back: where its car is (set by the scene's frame). */
  pose: Pose | null;
  /** The opening turn round the car is on: the scene holds the car. */
  showing: boolean;
  /** The view is up close on the car (the shadows are spent on it). */
  closeUp: number;
  /** Where the camera looks, how far back it is, and its slant. */
  x: number;
  z: number;
  dist: number;
  tilt: number;
  halfH: number;
  halfV: number;
};

/** A promo film's camera for this frame (dev server only). */
type FilmWindow = Window & {
  __filmCam?: (scene: {
    car: { x: number; z: number; heading: number };
    centre: { x: number; z: number };
    others: { x: number; z: number; flipped: boolean }[];
  }) => {
    at: [number, number, number];
    aim: [number, number, number];
    fov?: number;
  } | null;
};

/** One car's size, for the turn round the car to look over it. */
type Size = { length: number; width: number; height: number };

export type BoardViewProps = {
  driving: boolean;
  attempt: number;
  seat: Seat;
  focus: boolean;
  sweep: boolean;
  /** Less motion asked for: no turn round the car, no shots. */
  calm: boolean;
  challenge: BoardChallenge | null;
  goal: Goal | null;
  drivenSize: Size;
  otherSizes: readonly Size[];
  /** The learner's car is on the table in its paint (or given up on). */
  playerShown: React.RefObject<boolean>;
  /** Cars that can be picked, and places to find: their buttons. */
  pickable: readonly { id: string; x: number; z: number }[];
  sun: React.RefObject<THREE.DirectionalLight | null>;
  frame: ViewFrame;
  /** The scene asks for a frame when nothing is moving (`frameloop="demand"`). */
  invalidate: () => void;
};

const scratch = {
  target: new THREE.Vector3(),
  spherical: new THREE.Spherical(),
  probe: new THREE.Vector3(),
  lensAt: new THREE.Vector3(),
  lensAim: new THREE.Vector3(),
};

export function BoardView(props: BoardViewProps) {
  const controls = React.useRef<CameraControlsImpl>(null);
  const perspective = React.useRef<THREE.PerspectiveCamera>(null!);
  const ortho = React.useRef<THREE.OrthographicCamera>(null!);
  const [diorama, setDiorama] = React.useState(false);
  const latest = React.useRef(props);
  latest.current = props;

  const rig = React.useRef<Rig>({
    dist: 0,
    zoom: 0,
    linger: 0,
    x: CX,
    z: CZ,
    snappedFor: -1,
    seat: null,
    look: 1,
    tight: 0,
    ring: 0,
    returning: false,
    near: 0,
    intro: 0,
    show: 0,
    quiet: 0,
    idle: -1,
    idleExit: 0,
    reel: null,
    idleFrom: null,
  });
  /** Where a lesson shot has the camera, damped toward it. */
  const lens = React.useRef({ on: false });
  /** The learner's hands on the view, and what the frame last set. */
  const hands = React.useRef({
    gesture: false,
    moved: 0,
    lastAsk: -1,
    setX: NaN,
    setZ: NaN,
    setDist: NaN,
    wasFree: false,
    /** A shot or the turn round the car held the camera last frame. */
    lastSpecial: false,
    /** A finger, the mouse or a key anywhere since the last frame. */
    poked: false,
  });
  // Anything the learner does on the page wakes the board from its idle loop.
  React.useEffect(() => {
    const poke = () => {
      hands.current.poked = true;
    };
    const events = ["pointerdown", "keydown", "wheel"] as const;
    for (const e of events)
      window.addEventListener(e, poke, { capture: true, passive: true });
    return () => {
      for (const e of events)
        window.removeEventListener(e, poke, { capture: true });
    };
  }, []);
  /** The diorama's own clock: gliding out, then held. */
  const swap = React.useRef<{
    want: boolean;
    t: number;
    glided: boolean;
    framed: CameraControlsImpl | null;
  }>({ want: false, t: 0, glided: false, framed: null });

  /** Each controls instance (a new one comes with a new camera), set up once. */
  const configured = React.useRef(new WeakSet<CameraControlsImpl>());
  const configure = (c: CameraControlsImpl, flat: boolean) => {
    configured.current.add(c);
    // Slide and zoom only, never turn.
    c.azimuthRotateSpeed = 0;
    c.polarRotateSpeed = 0;
    // (A truck runs along the ground in camera-controls 3: a drag up the
    // screen slides the view away from you over the table.)
    c.dollyToCursor = false;
    c.smoothTime = 0.25;
    c.draggingSmoothTime = 0.08;
    c.mouseButtons.left = ACTION.TRUCK;
    c.mouseButtons.right = ACTION.TRUCK;
    c.mouseButtons.middle = flat ? ACTION.ZOOM : ACTION.DOLLY;
    c.mouseButtons.wheel = flat ? ACTION.ZOOM : ACTION.DOLLY;
    c.touches.one = ACTION.TOUCH_TRUCK;
    c.touches.two = flat ? ACTION.TOUCH_ZOOM_TRUCK : ACTION.TOUCH_DOLLY_TRUCK;
    c.touches.three = ACTION.NONE;
    // drei's CameraShake listens for "change": camera-controls says
    // "update". Passed on, so the shake starts from where the controls put
    // the camera each frame rather than from where it once was.
    c.addEventListener("update", () => c.dispatchEvent({ type: "change" }));
    // A finger or the mouse takes the view. Off the clock, or with the car
    // standing, that is a look round at once; with the car under way it is
    // read as it goes (a zoom only sets how close the drive closes in).
    c.addEventListener("controlstart", () => {
      hands.current.gesture = true;
      hands.current.moved = 0;
      if (!cam.underWay && !cam.free) {
        cam.free = true;
        cam.follow = false;
        cam.back = null;
      }
    });
    c.addEventListener("controlend", () => {
      hands.current.gesture = false;
    });
  };

  const shake = React.useRef<ShakeController>(undefined);

  // ---- the camera: fixed to the seat, it only zooms and slides ----
  useFrame((state, delta) => {
    const p = latest.current;
    const c = controls.current;
    if (!c) return;
    if (!configured.current.has(c)) configure(c, diorama);
    const dt = Math.min(delta, 0.1);
    const { driving, attempt, seat, focus, sweep, calm, challenge, goal } = p;
    const r = rig.current;
    const fresh = r.snappedFor !== attempt || r.seat !== seat;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const halfV = (VFOV * DEG) / 2;
    const halfH = Math.atan(Math.tan(halfV) * aspect);
    const spanOf = (d: number) => 2 * d * Math.tan(halfH);
    const distOf = (span: number) => span / 2 / Math.tan(halfH);
    const pose = p.frame.pose;
    const at = driving ? shown : car;

    const moving = driving && Math.abs(car.speed) > MOVING;
    // A thumb on the stick counts as driving, so a car held against a kerb or
    // waiting on reverse gear doesn't send the view out and back in.
    const busy =
      moving || (driving && Math.hypot(stick.x, stick.y) > STICK_DEADZONE);
    r.linger = busy ? LINGER : Math.max(0, r.linger - dt);
    // On a phone, before the car has set off, the view waits part-way in: far
    // enough out to see the road ahead, close enough to see which car is
    // yours. Backed right off, the car is a few pixels long.
    const waiting = driving && !hasMoved() && aspect < 1 ? START_CLOSE : 0;
    const wantIn = focus || (driving && (busy || r.linger > 0)) ? 1 : waiting;
    if (fresh) {
      r.zoom = waiting;
      r.look = 1;
      r.tight = 0;
      r.ring = 0;
    } else {
      const rate = wantIn > r.zoom ? 2.4 : 1.3;
      r.zoom += (wantIn - r.zoom) * (1 - Math.exp(-dt * rate));
    }
    const close = ease(r.zoom);
    const away = AWAY[seat];
    const sideways = seat === "east" || seat === "west";

    // Backed off: the whole table on a wide screen, part of it on a tall one.
    const edge = 2 * (FRAME + MARGIN) + 6;
    const across = (sideways ? BOARD_H : BOARD_W) + edge;
    const deep = (sideways ? BOARD_W : BOARD_H) + edge;
    const whole =
      1.13 *
      Math.max(
        across / 2 / Math.tan(halfH),
        (deep * Math.sin(TILT_OUT) * 0.56) / Math.tan(halfV),
      );
    const wide = clamp((aspect - 0.75) / 0.5, 0, 1);
    const part = SPAN_PART / 2 / Math.tan(halfH);
    const farOut = Math.min(whole, lerp(part, whole, wide));
    const depthOut = (2 * farOut * Math.tan(halfV)) / Math.sin(TILT_OUT);
    const partX = clamp(
      car.x + away.x * 0.12 * depthOut,
      BOUNDS.x0 + 8,
      BOUNDS.x1 - 8,
    );
    const partZ = clamp(
      car.z + away.z * 0.12 * depthOut,
      BOUNDS.z0 + 8,
      BOUNDS.z1 - 8,
    );
    const outX = lerp(partX, CX, wide);
    const outZ = lerp(partZ, CZ, wide);

    // Closed in: the car, a little of the road ahead of it, and more of the
    // table beyond it than in front. Backing up, it looks past the tail
    // instead of the nose, and closes in further, because a bay is a tight
    // fit.
    const backing = driving && view.reversing;
    const turnRate = 1 - Math.exp(-dt * 3);
    r.look += ((backing ? -1 : 1) - r.look) * turnRate;
    r.tight += ((backing ? 1 : 0) - r.tight) * turnRate;
    // On and near the roundabout the view draws out to show all of it, so
    // the exits and the yellow cross stay on screen. Only where the close
    // view is narrower than that: a wide screen already shows it.
    const pull = driving && !backing ? ringPull(Math.hypot(at.x, at.z)) : 0;
    r.ring = fresh ? pull : r.ring + (pull - r.ring) * (1 - Math.exp(-dt * 2));
    // How close is the learner's to choose. How far it backs off is not, so
    // pushing the stick always closes in.
    cam.underWay = busy;
    cam.inSpan = SPAN_IN * Math.max(1, aspect / 0.62);
    cam.outSpan = spanOf(farOut);
    cam.aspect = aspect;
    cam.max = spanOf(whole);
    const inSpan =
      cam.driveSpan === null ? cam.inSpan : asDriveSpan(cam.driveSpan);
    const carIn = distOf(inSpan) * lerp(1, REVERSE_CLOSER, r.tight);
    // A little more of the roundabout, never further than the backed-off
    // view, and never closer than the learner's own zoom: it only draws out.
    const ringIn = Math.min(farOut, distOf(RING_VIEW));
    const nearIn = lerp(carIn, Math.max(carIn, ringIn), r.ring);
    const depthIn = (2 * nearIn * Math.tan(halfV)) / Math.sin(TILT_IN);
    const nose = dirOf(at.heading);
    const ahead = { x: nose.x * r.look, z: nose.z * r.look };
    // The joystick covers the bottom of the screen and the task card the top:
    // hold the car in the clear part between them, not under the thumb. With
    // the examiner's card up, that is higher still.
    const tall = Math.max(1, state.size.height);
    const lift = clamp(
      focus
        ? // The card may fill the lower 62% of the screen, and only the
          // buttons are left along the top.
          (SHEET_SHARE * tall - SHEET_HUD_PX) / 2 / tall
        : (PAD_PX - HUD_PX) / 2 / tall,
      0.03,
      0.3,
    );
    // Drawn out, it looks a little way from the car toward the roundabout's
    // middle, so the island and the exits ahead are in the clear part of the
    // screen and the car is never pushed off its edge.
    const ringAim = ringIn > carIn ? r.ring * RING_AIM : 0;
    const inX = lerp(at.x + ahead.x * 4, 0, ringAim) - away.x * lift * depthIn;
    const inZ = lerp(at.z + ahead.z * 4, 0, ringAim) - away.z * lift * depthIn;

    const distance = lerp(farOut, nearIn, close);
    let goalX = lerp(outX, inX, close);
    let goalZ = lerp(outZ, inZ, close);
    // The opening look: on a screen that shows only part of the table, the
    // view starts on the finish and slides back to the car. A push of the
    // stick ends it at once. With a way blocked, the upside-down car is the
    // thing to see first.
    const blockAt = challenge?.otherCars.find((other) => other.flipped);
    const look = blockAt ?? goal;
    const carThere = p.playerShown.current;
    // First, the turn round the car (showcase.ts), on a visit's first drive
    // only (opening-turn.ts): a retry or the next task starts at once. The
    // stick does not cut it short: the car waits for it (owner, 2026-11-21).
    // Taking the view with a drag or a pinch still glides out of it.
    if (fresh) {
      r.show = sweep && !calm && takeOpeningTurn() ? SHOW_TOTAL : 0;
    } else {
      if (focus || cam.free) r.show = skipTo(r.show);
      // The turn round the car waits for the car to be there.
      if (driving && carThere) r.show = Math.max(0, r.show - dt);
    }
    if (fresh) {
      r.intro =
        sweep &&
        !calm &&
        look != null &&
        wide < 1 &&
        Math.hypot(look.x - car.x, look.z - car.z) > (blockAt ? 12 : SWEEP_FROM)
          ? (blockAt ? SWEEP_HOLD * 2 : SWEEP_HOLD) + SWEEP_MOVE
          : 0;
    } else if (busy || focus) {
      r.intro = 0;
    } else if (driving && r.show <= 0) {
      // The look at the finish waits for the close-up to end.
      r.intro = Math.max(0, r.intro - dt);
    }
    if (r.intro > 0 && look) {
      const t = ease(clamp(r.intro / SWEEP_MOVE, 0, 1));
      goalX = lerp(goalX, look.x, t);
      goalZ = lerp(goalZ, look.z, t);
    }
    // The car waits while the opening turn round it plays, from the first
    // frame of a try (set just above when the try is fresh).
    p.frame.showing = driving && r.show > 0;
    let near = close;
    const k = fresh ? 1 : 1 - Math.exp(-dt * 4);

    // ---- the learner's hands on the view ----
    const h = hands.current;
    // A slide or a zoom is a look round the table. Once the stick is pushed
    // the view goes back to the drive, which follows the car and closes in.
    if (busy && cam.free && !h.gesture) endLook();
    // What the learner did to the view since the last frame: the controls
    // moved it on from where the frame put it.
    const before = c.getTarget(scratch.target, true);
    const radius = c.getSpherical(scratch.spherical, true).radius;
    const slid = Number.isFinite(h.setX)
      ? Math.hypot(before.x - h.setX, before.z - h.setZ)
      : 0;
    const zoomed = Number.isFinite(h.setDist) ? radius / h.setDist : 1;
    if (!cam.free && !diorama) {
      if (h.gesture) h.moved += slid;
      if (h.moved > 0.4 || (!cam.underWay && slid > 0.05)) {
        // A slide: a look round the table.
        cam.free = true;
        cam.follow = false;
        cam.back = null;
      } else if (Math.abs(zoomed - 1) > 0.002) {
        if (cam.underWay) {
          // A pinch with the car moving: how close the drive closes in.
          cam.driveSpan = asDriveSpan((cam.driveSpan ?? cam.inSpan) * zoomed);
        } else {
          cam.free = true;
          cam.zoomed = true;
          cam.follow = false;
          cam.back = null;
        }
      }
    } else if (cam.free && h.gesture && Math.abs(zoomed - 1) > 0.002) {
      cam.zoomed = true;
    }

    const free = cam.free && !diorama;
    const asked = cam.ask !== h.lastAsk;
    h.lastAsk = cam.ask;
    if (free) {
      r.returning = true;
      // The controls hold the view: the frame reads it back, so the drive
      // can glide back from exactly here. While a shot or the turn round
      // the car held the camera last frame, the controls hold that, not the
      // learner's view: the view underneath is kept as it was.
      const underShot = h.lastSpecial;
      if (!h.wasFree) {
        c.minDistance = distOf(cam.min);
        c.maxDistance = distOf(cam.max);
        c.setBoundary(LOOK_BOX);
      }
      const nearOf = (d: number) =>
        clamp((whole - d) / Math.max(1, whole - nearIn), 0, 1);
      const depthAt = (d: number) =>
        (2 * d * Math.tan(halfV)) /
        Math.sin(lerp(TILT_OUT, TILT_IN, nearOf(d)));
      if (!driving && cam.follow && pose) {
        cam.x = pose.x;
        cam.z = pose.z;
      }
      const follows = cam.follow && (driving || pose !== null);
      if (asked || follows) {
        // Asked to move (a button, a look at the finish), or following a
        // car: glide there.
        cam.span = clamp(cam.span, cam.min, cam.max);
        {
          const d = distOf(cam.span);
          const depth = depthAt(d);
          if (driving) {
            if (cam.follow) {
              // The car and a little of the road ahead of it, as the drive's
              // own view has it. Backed right off, it is the middle of the
              // table.
              const out = clamp((cam.span / cam.max - 0.7) / 0.3, 0, 1);
              cam.x = lerp(
                clamp(
                  at.x + ahead.x * 4 - away.x * lift * depth,
                  BOUNDS.x0,
                  BOUNDS.x1,
                ),
                CX,
                out,
              );
              cam.z = lerp(
                clamp(
                  at.z + ahead.z * 4 - away.z * lift * depth,
                  BOUNDS.z0,
                  BOUNDS.z1,
                ),
                CZ,
                out,
              );
            }
          }
          // A panel over the bottom of the screen: look a little nearer, so
          // what matters sits above it; and a panel down the left: look a
          // little to the left, so it sits in the middle of what is left.
          const side = spanOf(d) * cam.side;
          const gx = driving
            ? cam.x
            : cam.x - away.x * cam.lift * depth - -away.z * side;
          const gz = driving
            ? cam.z
            : cam.z - away.z * cam.lift * depth - away.x * side;
          const t = lerp(TILT_OUT, TILT_IN, nearOf(d));
          const turn = SEAT_ANGLE[seat];
          const lookY = lerp(-5, 0, nearOf(d));
          r.near = nearOf(d);
          if (underShot) {
            // Under a shot: the view it glides back to is here.
            r.x = gx;
            r.z = gz;
            r.dist = d;
          } else {
            void c.setLookAt(
              gx + d * Math.cos(t) * Math.sin(turn),
              lookY + d * Math.sin(t),
              gz + d * Math.cos(t) * Math.cos(turn),
              gx,
              lookY,
              gz,
              true,
            );
          }
        }
      } else if (!underShot) {
        // The view is the learner's (or gliding where it was asked): keep
        // `cam` in step with it.
        const d = c.getSpherical(scratch.spherical, false).radius;
        const now = c.getTarget(scratch.target, false);
        cam.span = spanOf(d);
        if (driving) {
          cam.x = now.x;
          cam.z = now.z;
        } else {
          const depth = depthAt(d);
          const side = spanOf(d) * cam.side;
          cam.x = now.x + away.x * cam.lift * depth + -away.z * side;
          cam.z = now.z + away.z * cam.lift * depth + away.x * side;
        }
      }
      if (!underShot) {
        // Where the view is, for the shadows and for gliding back.
        const now = c.getTarget(scratch.target, false);
        r.x = now.x;
        r.z = now.z;
        r.dist = c.getSpherical(scratch.spherical, false).radius;
      }
      near = r.near;
    } else {
      if (h.wasFree) {
        // Back to the drive: free of the look's limits.
        c.minDistance = Number.EPSILON;
        c.maxDistance = Infinity;
        c.setBoundary();
      }
      if (fresh || r.dist === 0) r.returning = false;
      if (r.returning) {
        r.dist += (distance - r.dist) * k;
        r.near += (close - r.near) * k;
        near = r.near;
        if (
          Math.abs(distance - r.dist) < 0.3 &&
          Math.abs(close - r.near) < 0.01
        ) {
          r.returning = false;
        }
      } else {
        r.dist = distance;
      }
      cam.x = r.x;
      cam.z = r.z;
      cam.span = spanOf(r.dist);
      r.near = near;
      r.x += (goalX - r.x) * k;
      r.z += (goalZ - r.z) * k;
    }
    h.wasFree = free;
    r.snappedFor = attempt;
    r.seat = seat;
    const tiltNow = lerp(TILT_OUT, TILT_IN, near);

    const lookY = lerp(-5, 0, near);
    const angle = SEAT_ANGLE[seat];
    let camX = r.x + r.dist * Math.cos(tiltNow) * Math.sin(angle);
    let camY = lookY + r.dist * Math.sin(tiltNow);
    let camZ = r.z + r.dist * Math.cos(tiltNow) * Math.cos(angle);
    let aimX = r.x;
    let aimY = lookY;
    let aimZ = r.z;
    // The opening close-up, blended over the seat's view: the seat's view
    // keeps running underneath, so going back to it is seamless.
    let closeUp = 0;
    let fov = VFOV;
    let special = false;
    if (r.show > 0) {
      const turn = showcasePose({
        left: r.show,
        seatAngle: angle,
        car,
        aspect,
        halfV,
        frame: SHOWCASE_FRAME,
        // The cars standing by: the camera looks over them, upright or not.
        cars: (view.others.length
          ? view.others
          : (challenge?.otherCars ?? [])
        ).map((other, i) => ({ ...other, ...p.otherSizes[i] })),
        size: p.drivenSize,
      });
      const from = showcaseCamera(turn);
      closeUp = turn.weight;
      camX = lerp(camX, from.x, closeUp);
      camY = lerp(camY, from.y, closeUp);
      camZ = lerp(camZ, from.z, closeUp);
      aimX = lerp(aimX, turn.target.x, closeUp);
      aimY = lerp(aimY, turn.target.y, closeUp);
      aimZ = lerp(aimZ, turn.target.z, closeUp);
      special = true;
    }
    // The idle reel (`idle-reel.ts`, owner 2026-12-05): the board left
    // alone, the camera films the school's car from angle after angle and
    // the wall's banner behind it, blended over the seat's view as the
    // opening turn is; any touch glides it back.
    const alone =
      driving &&
      carThere &&
      !calm &&
      !busy &&
      !focus &&
      !free &&
      !diorama &&
      !cam.diorama &&
      !asked &&
      !h.gesture &&
      !h.poked &&
      r.show <= 0 &&
      r.intro <= 0 &&
      !p.frame.showing &&
      !fresh;
    h.poked = false;
    r.quiet = alone ? r.quiet + dt : 0;
    const reelScene = {
      car,
      seatAngle: angle,
      aspect,
      frame: SHOWCASE_FRAME,
      cars: (view.others.length
        ? view.others
        : (challenge?.otherCars ?? [])
      ).map((other, i) => ({ ...other, ...p.otherSizes[i] })),
    };
    let reel: ReelPose | null = null;
    if (r.quiet >= IDLE_AFTER && r.show <= 0) {
      if (r.idle < 0 || !r.reel) {
        // A new draw of shots each time the board is left alone.
        r.idle = 0;
        r.reel = planReel(reelScene, Math.random() * 1000);
      } else {
        r.idle += dt;
      }
      r.idleExit = 0;
      reel = reelPose(r.idle, reelScene, r.reel);
      r.idleFrom = reel;
    } else {
      if (r.idle >= 0 && r.idleFrom && r.idleFrom.weight > 0) {
        // Acted mid-shot: glide back to the seat from where it was.
        r.idleExit = IDLE_EXIT;
      }
      r.idle = -1;
      r.reel = null;
      if (r.idleExit > 0 && r.idleFrom && !fresh) {
        r.idleExit = Math.max(0, r.idleExit - dt);
        reel = {
          ...r.idleFrom,
          weight: r.idleFrom.weight * ease(r.idleExit / IDLE_EXIT),
        };
      } else {
        r.idleExit = 0;
        r.idleFrom = null;
      }
    }
    if (reel && reel.weight > 0) {
      closeUp = Math.max(closeUp, reel.weight);
      // Nearer and nearer the car geometrically (`nearing`), never a dash at
      // the end; the aim keeps step, so the car stays in the picture.
      const w = nearing(
        reel.weight,
        Math.hypot(camX - car.x, camY, camZ - car.z),
        Math.hypot(reel.at.x - car.x, reel.at.y, reel.at.z - car.z),
      );
      camX = lerp(camX, reel.at.x, w);
      camY = lerp(camY, reel.at.y, w);
      camZ = lerp(camZ, reel.at.z, w);
      aimX = lerp(aimX, reel.aim.x, w);
      aimY = lerp(aimY, reel.aim.y, w);
      aimZ = lerp(aimZ, reel.aim.z, w);
      fov = lerp(fov, reel.fov, w);
      special = true;
    }
    // A lesson's camera (`director.ts`, owner 2026-12-04): its shot, glided
    // into and out of over the view above, which keeps running underneath.
    const directed = driving
      ? null
      : directorFrame(
          {
            car: { x: car.x, z: car.z, heading: car.heading },
            centre: { x: CX, z: CZ },
            // `state.size`: the lesson slot's shape, so a shot fits it.
            aspect,
          },
          { at: [camX, camY, camZ], aim: [aimX, aimY, aimZ], fov: VFOV },
          dt,
          calm,
        );
    const shotWantsDiorama = directed?.ortho === true;
    if (directed && !shotWantsDiorama) {
      fov = directed.pose.fov;
      if (!lens.current.on || directed.lag <= 0) {
        scratch.lensAt.set(...directed.pose.at);
        scratch.lensAim.set(...directed.pose.aim);
      } else {
        // An operator's lag on a moving car (`maath`'s critically damped
        // ease): the camera trails its mark, never whipped round by a turn.
        damp3(scratch.lensAt, directed.pose.at, directed.lag, dt);
        damp3(scratch.lensAim, directed.pose.aim, directed.lag * 0.6, dt);
      }
      lens.current.on = true;
      [camX, camY, camZ] = [
        scratch.lensAt.x,
        scratch.lensAt.y,
        scratch.lensAt.z,
      ];
      [aimX, aimY, aimZ] = [
        scratch.lensAim.x,
        scratch.lensAim.y,
        scratch.lensAim.z,
      ];
      if (directed.close) closeUp = 1;
      special = true;
      // A shot moves with the car or the clock: keep drawing.
      p.invalidate();
    } else {
      lens.current.on = false;
    }
    // The promo films (marketing/social/film) may take the camera for a
    // shot: a sweep of the room, a tracking shot beside the car. Dev server
    // only; a production build drops this whole block.
    if (import.meta.env.DEV) {
      const film = (window as FilmWindow).__filmCam?.({
        car: { x: car.x, z: car.z, heading: car.heading },
        centre: { x: CX, z: CZ },
        others: (challenge?.otherCars ?? []).map((other, i) => {
          const one = view.others[i] ?? other;
          return { x: one.x, z: one.z, flipped: !!other.flipped };
        }),
      });
      if (film) {
        [camX, camY, camZ] = film.at;
        [aimX, aimY, aimZ] = film.aim;
        fov = film.fov ?? VFOV;
        special = true;
      }
    }

    // ---- the diorama: glide out, then the camera with no perspective ----
    const s = swap.current;
    const wantDiorama = (cam.diorama || shotWantsDiorama) && !special;
    if (wantDiorama !== s.want) {
      s.want = wantDiorama;
      s.t = 0;
      s.glided = false;
    }
    s.t += dt;
    const dioramaDist = whole * 1.15;
    const standAt = (d: number) =>
      [
        CX + d * Math.cos(DIORAMA_TILT) * Math.sin(angle),
        d * Math.sin(DIORAMA_TILT),
        CZ + d * Math.cos(DIORAMA_TILT) * Math.cos(angle),
      ] as const;
    if (wantDiorama && !diorama) {
      // Out first, in perspective, to where the diorama will stand: the
      // swap then changes almost nothing on the screen.
      if (!s.glided) {
        s.glided = true;
        void c.setLookAt(...standAt(dioramaDist), CX, 0, CZ, true);
      }
      if (s.t > DIORAMA_GLIDE) setDiorama(true);
    } else if (!wantDiorama && diorama) {
      // Back in: the drive's view glides in from the whole table.
      r.returning = true;
      r.dist = dioramaDist;
      r.near = 0;
      r.x = CX;
      r.z = CZ;
      setDiorama(false);
    } else if (diorama) {
      if (s.framed !== c) {
        // The diorama's camera stands where the perspective one glided to,
        // and frames the whole table.
        s.framed = c;
        void c.setLookAt(...standAt(600), CX, 0, CZ, false);
        // Framed by the table's sphere: fitToBox would square the camera to
        // the box (straight down or flat on), and the owner bans a flat
        // top-down board. The slant stays.
        void c.fitToSphere(TABLE_SPHERE, true);
      }
    } else if (special || !free) {
      // The drive's view, a turn round the car, a shot or a film: the pose
      // set whole, each frame.
      const lensNow = perspective.current;
      if (Math.abs(lensNow.fov - fov) > 0.01) {
        lensNow.fov = fov;
        lensNow.updateProjectionMatrix();
      }
      void c.setLookAt(camX, camY, camZ, aimX, aimY, aimZ, false);
      h.setX = aimX;
      h.setZ = aimZ;
      h.setDist = Math.hypot(camX - aimX, camY - aimY, camZ - aimZ);
    }
    if (free) {
      const now = c.getTarget(scratch.target, true);
      h.setX = now.x;
      h.setZ = now.z;
      h.setDist = c.getSpherical(scratch.spherical, true).radius;
    }

    h.lastSpecial = special && !diorama;

    // A bump shakes the view a little.
    shake.current?.setIntensity(driving ? Math.min(1, view.jolt) : 0);

    const f = p.frame;
    f.closeUp = closeUp;
    f.x = closeUp > 0.5 ? car.x : r.x;
    f.z = closeUp > 0.5 ? car.z : r.z;
    f.dist = diorama ? whole * 1.2 : r.dist;
    f.tilt = diorama ? DIORAMA_TILT : tiltNow;
    f.halfH = halfH;
    f.halfV = halfV;

    // Still easing after the car has stopped: ask for another frame.
    const settled =
      !free &&
      Math.abs(distance - r.dist) < 0.05 &&
      Math.abs(wantIn - r.zoom) < 0.004 &&
      Math.hypot(goalX - r.x, goalZ - r.z) < 0.03;
    if (!driving && !settled) p.invalidate();
  }, -2);

  // ---- once the camera has moved: the shadows, and what the page draws ----
  useFrame((state) => {
    const p = latest.current;
    const f = p.frame;
    const { driving, challenge, goal } = p;
    // The sun's shadows are spent on the part of the board in view: closed
    // in on a car, the same shadow picture covers a fifth of the ground it
    // does for the whole table, so the car's shadow has a clean edge.
    const light = p.sun.current;
    if (light?.castShadow) {
      const groundAcross = 2 * f.dist * Math.tan(f.halfH);
      const groundDeep = (2 * f.dist * Math.tan(f.halfV)) / Math.sin(f.tilt);
      // Up close round the car, the picture is spent on the car alone.
      const want =
        f.closeUp > 0.5
          ? CLOSE_UP_SHADOW
          : 0.575 * Math.hypot(groundAcross, groundDeep) + 6;
      const half = SHADOW_STEPS.find((step) => step >= want) ?? SHADOW_REACH;
      // Backed right off it is the whole table, about its middle.
      const room = SHADOW_REACH - half;
      const px = clamp(f.x, CX - room, CX + room);
      const pz = clamp(f.z, CZ - room, CZ + room);
      // Moved in whole pixels of the shadow picture, so edges don't shimmer
      // as the view slides.
      const texel = (2 * half) / light.shadow.mapSize.x;
      const u = px * SUN_RIGHT.x + pz * SUN_RIGHT.z;
      const v = px * SUN_UP.x + pz * SUN_UP.z;
      const du = Math.round(u / texel) * texel - u;
      const dv = Math.round(v / texel) * texel - v;
      light.target.position.set(
        px + SUN_RIGHT.x * du + SUN_UP.x * dv,
        SUN_UP.y * dv,
        pz + SUN_RIGHT.z * du + SUN_UP.z * dv,
      );
      light.position.copy(light.target.position).add(SUN_OFFSET);
      light.target.updateMatrixWorld();
      const lensOf = light.shadow.camera;
      if (lensOf.right !== half) {
        lensOf.left = -half;
        lensOf.right = half;
        lensOf.top = half;
        lensOf.bottom = -half;
        lensOf.updateProjectionMatrix();
        // Enough to stop the surface shading itself, and no more: about a
        // pixel of the shadow picture.
        light.shadow.normalBias = Math.max(0.03, 0.83 * texel);
      }
    }

    const probe = scratch.probe;
    const camera = state.camera;
    camera.updateMatrixWorld();
    const at = driving ? shown : car;
    // Where the finish is on the screen, for the marker drawn over the table.
    finish.on = driving && goal !== null;
    if (goal && driving) {
      probe.set(goal.x, FENCE_H, goal.z).project(camera);
      // Behind the camera the picture is turned over: turn it back, and push
      // it well off the screen.
      if (probe.z > 1) {
        const far = 3 / Math.max(0.001, Math.abs(probe.x), Math.abs(probe.y));
        probe.x *= -far;
        probe.y *= -far;
      }
      finish.x = (probe.x + 1) / 2;
      finish.y = (1 - probe.y) / 2;
      finish.metres = Math.hypot(goal.x - car.x, goal.z - car.z);
    }

    // Where the learner's car and the upside-down cars are on the screen, so
    // nothing is drawn over them.
    blockSpots.length = 0;
    if (driving && challenge) {
      probe.set(at.x, 1, at.z).project(camera);
      if (probe.z <= 1) {
        blockSpots.push({ x: (probe.x + 1) / 2, y: (1 - probe.y) / 2 });
      }
      for (const other of challenge.otherCars) {
        if (!other.flipped) continue;
        probe.set(other.x, 1, other.z).project(camera);
        if (probe.z > 1) continue;
        blockSpots.push({ x: (probe.x + 1) / 2, y: (1 - probe.y) / 2 });
      }
    }

    // Where each car that can be picked is on the screen, for its button,
    // and each place a learner is asked to find, for its pin.
    picks.length = 0;
    if (!driving) {
      for (const spot of p.pickable) {
        probe.set(spot.x, 1.2, spot.z).project(camera);
        if (probe.z > 1) continue;
        picks.push({
          id: spot.id,
          x: (probe.x + 1) / 2,
          y: (1 - probe.y) / 2,
        });
      }
      for (const mark of marks) {
        probe.set(mark.x, 0.4, mark.z).project(camera);
        if (probe.z > 1) continue;
        picks.push({
          id: mark.id,
          x: (probe.x + 1) / 2,
          y: (1 - probe.y) / 2,
        });
      }
    }
  }, -0.5);

  return (
    <>
      <PerspectiveCamera
        ref={perspective}
        makeDefault={!diorama}
        fov={VFOV}
        near={4}
        far={2600}
        position={[CX, 240, CZ + 260]}
      />
      <OrthographicCamera
        ref={ortho}
        makeDefault={diorama}
        near={1}
        far={3000}
        position={[CX, 240, CZ + 260]}
      />
      <CameraControls ref={controls} makeDefault />
      <CameraShake
        ref={shake}
        intensity={0}
        maxYaw={0.012}
        maxPitch={0.012}
        maxRoll={0.006}
        yawFrequency={9}
        pitchFrequency={11}
        rollFrequency={7}
      />
    </>
  );
}

/** A double tap on the table: the whole table, or back to the car. */
export function doubleTap(driving: boolean): void {
  if (driving) followCar();
  else fitTable();
}

/** Is less motion asked for? Read once on the page, never during render. */
export function useCalm(): boolean {
  const [calm, setCalm] = React.useState(false);
  React.useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setCalm(query.matches);
    const changed = () => setCalm(query.matches);
    query.addEventListener?.("change", changed);
    return () => query.removeEventListener?.("change", changed);
  }, []);
  return calm;
}
