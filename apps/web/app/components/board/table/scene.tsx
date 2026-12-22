/**
 * The table's scene: the classroom, the table and its paint, the cars, the
 * marks on the board, the physics, the camera and the drive's Hud, put
 * together, and the frame work that moves them, split by what it does
 * (negative priorities only, `docs/3d.md` rule 4):
 *
 *   -100  the physics steps (`<SteppedPhysics>`), the drive and the referee
 *         round each step (`board-physics.tsx`)
 *     -4  the drive's frame: the car drawn between steps, a route playing
 *         back, the turn round the car holding the drive
 *     -3  the cars on the table: where each stands, its wheels and lamps,
 *         the marks' pulses
 *     -2  the camera (`view.tsx`), then drei's controls apply it at -1
 *   -0.5  the shadow fit and the screen positions the page draws over the
 *         table; the mirror
 *
 * Moving the view or driving never re-renders React: everything per frame
 * goes through refs and the module-scope state in `runtime.ts` and
 * `stage.ts`.
 */
import { useFBO } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  BoardCar,
  CarReflection,
  type RoofArt,
} from "@workspace/board-3d/table/board-car";
import {
  BoardPaint,
  boardPaintShapes,
  paintPicture,
} from "@workspace/board-3d/table/board-paint";
import {
  type CarParts,
  rollWheels,
  steerWheels,
} from "@workspace/board-3d/table/car-parts";
import { Quietly } from "@workspace/board-3d/table/quietly";
import { Reflections } from "@workspace/board-3d/table/reflections";
import { Room } from "@workspace/board-3d/table/room";
import {
  CX,
  CZ,
  ROOM_COLOUR,
  SUN_OFFSET,
} from "@workspace/board-3d/table/shared";
import { SchoolBrass, TableTop } from "@workspace/board-3d/table/table-top";
import {
  BOARD_CARS,
  type BoardCarId,
  modelBeside,
  parkedModel,
  sizeOf,
} from "@workspace/board-core/cars";
import {
  type BoardChallenge,
  hasParkedCars,
} from "@workspace/board-core/challenges";
import { CAR_COLORS } from "@workspace/board-core/full-board";
import { parkedCars } from "@workspace/board-core/parking-layouts";
import { taskGoalBox } from "@workspace/board-core/route-demos";
import * as React from "react";
import type * as THREE from "three";

import { analytics } from "~/lib/analytics";
import { seesPromotions, useEntitlement } from "~/lib/auth/entitlement";
import { setDirectorWake } from "~/lib/board/director";
import type { Seat } from "~/lib/board/joystick";
import type { BoardTier } from "~/lib/board/quality";
import {
  createReplay,
  lastDrive,
  recordFrame,
  replayFrame,
} from "~/lib/board/replay";
import {
  car,
  recordSteps,
  setShowing,
  setVehicle as noteVehicle,
  shown,
  view,
} from "~/lib/board/runtime";
import {
  nextSchool,
  sponsorShown,
  useVisitSponsor,
} from "~/lib/board/sponsor-visit";
import { advance, setWake, useStage } from "~/lib/board/stage";
import { useStickHud } from "~/lib/board/stick-hud";
import {
  firstShowing,
  pickSceneAd,
  promosOffInAddress,
  visitOf,
} from "~/lib/promos/scene-ad";
import { usePromos } from "~/lib/promos/store";
import type { PromoSlot } from "~/lib/promos/types";
import { DevProbe } from "~/lib/three/dev-probe";
import { useModel } from "~/lib/three/use-model";
import { holdWarm, warmFiles } from "~/lib/three/warm";

import type { ExtraCar } from "../board-table";
import { useParkingLayout } from "../use-parking-layout";
import { BoardPhysics } from "./board-physics";
import { DriveHud } from "./drive-stick";
import { BoardKeys, ViewKeys } from "./keys";
import {
  chevronTexture,
  FinishFence,
  Glow,
  type Goal,
  GoalPlane,
  HoldStrip,
  Ribbons,
} from "./marks";
import { MIRROR_PX, MirrorCamera, MirrorInset } from "./mirror";
import { type Adapt, QualityWatch } from "./quality-watch";
import { BoardView, doubleTap, useCalm, type ViewFrame } from "./view";

/** The board with no task on (free drive, a still): one ad visit of its own. */
const NO_TASK = {};

/** How long the cars wait out of sight for their paint on a slow line (ms). */
const CAR_PATIENCE = 8000;

/** Parked cars' paints: no dark ones, lost on the tarmac (owner, 2026-12-21). */
const PARKED_PAINTS = ["#2456b4", "#dfe3e8", "#c3c8cf", "#1f7a4d"];
const PARKED_PLATES = ["KDA 101B", "KCB 442T", "KDG 907K", "KCY 365H"];

const srcOf = (id: BoardCarId) =>
  (BOARD_CARS.find((entry) => entry.id === id) ?? BOARD_CARS[0]).src;

/** A task's identity for its bodies and cars: a new task is new cars. */
const taskKeys = new WeakMap<object, number>();
let taskCount = 0;
function keyOf(task: object | null): number {
  if (!task) return 0;
  let key = taskKeys.get(task);
  if (key === undefined) {
    taskCount += 1;
    key = taskCount;
    taskKeys.set(task, key);
  }
  return key;
}

export type SceneProps = {
  challenge: BoardChallenge | null;
  driving: boolean;
  attempt: number;
  tier: BoardTier;
  seat: Seat;
  car: BoardCarId;
  paint?: string;
  learning?: boolean;
  focus?: boolean;
  sweep?: boolean;
  onReady?: () => void;
  extraCars?: readonly ExtraCar[];
  /** The shadow picture's size, or 0 for none: the ladder's say. */
  shadow: number;
  /**
   * Steps the quality ladder while the board draws without stopping
   * (`QualityWatch`). Left out on a still, which never adapts.
   */
  adapt?: Adapt;
  /** A still (`/tools/og`): sharp, and with the promotions off. */
  still: boolean;
};

/** One car on the table as the scene asks for it. */
type CarSpec = {
  key: string;
  model: BoardCarId;
  base: string;
  wrap: string | null;
  roof: RoofArt | null;
  plate: string;
  flipped: boolean;
  /** Its paint (or ad) is waited for: it counts toward the board's ready. */
  gated: boolean;
  /** What it should look like now: its paint and roof board, by address. */
  look: string;
};

export function BoardScene(props: SceneProps) {
  const {
    challenge,
    driving,
    attempt,
    tier,
    seat,
    car: driven,
    paint,
    learning = false,
    focus = false,
    sweep = false,
    extraCars,
    shadow,
    still,
  } = props;
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);

  const simple = tier === "low";
  const high = tier === "high";
  const calm = useCalm();
  const sponsor = useVisitSponsor();
  const drivenSrc = srcOf(driven);
  const drivingRef = React.useRef(driving);
  drivingRef.current = driving;

  // The other models follow the driven one in the background, into the same
  // cache the cars read: the light copies on the lighter picture, which is
  // what `BoardCar` draws there.
  React.useEffect(() => {
    for (const entry of BOARD_CARS) {
      useModel.preload(simple ? entry.lite : entry.src);
    }
  }, [simple]);
  // The vehicle changes only while the car stands on its start line.
  React.useLayoutEffect(() => noteVehicle(driven), [driven]);
  // Warming the next files waits while the drive is live.
  React.useEffect(() => (driving ? holdWarm() : undefined), [driving]);
  // The turn round the car never outlives the table.
  React.useEffect(() => () => setShowing(false), []);
  // Every drive is recorded as it goes (after each physics step, every
  // second one), for "Watch your drive" once it is over. Recording only:
  // the replay never runs the physics again.
  React.useEffect(() => {
    if (!driving || !challenge) return;
    const recording = createReplay(challenge.otherCars.length);
    let steps = 0;
    const stop = recordSteps((at, poses) => {
      steps += 1;
      if (steps % 2 === 0) recordFrame(recording, at, poses);
    });
    return () => {
      stop();
      if (recording.count > 1) lastDrive.replay = recording;
    };
  }, [driving, attempt, challenge]);

  // ---- the board's paint ----
  const [plainTop, setPlainTop] = React.useState<{
    map: THREE.Texture | null;
  } | null>(null);
  const [paintShapes, setPaintShapes] = React.useState<ReturnType<
    typeof boardPaintShapes
  > | null>(null);
  const [boardDone, setBoardDone] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    let painted: THREE.Texture | null = null;
    // The paint as shapes, sharp at any distance. `?paint=picture` asks for
    // the old stretched picture instead, to set the two side by side.
    const asPicture =
      new URLSearchParams(window.location.search).get("paint") === "picture";
    const shapes = asPicture ? null : boardPaintShapes();
    if (shapes) {
      setPaintShapes(shapes);
      setPlainTop(null);
      setBoardDone(true);
      return;
    }
    // The drawing could not be read as shapes: wear it as a picture.
    setPlainTop({ map: null });
    const limit = gl.capabilities.maxTextureSize;
    const wanted = high ? 2048 : 1280;
    const width = Math.min(wanted, Math.floor((limit * 137.8) / 215.9));
    paintPicture(width)
      .then((texture) => {
        if (!alive) return texture.dispose();
        painted = texture;
        texture.anisotropy = Math.min(
          high ? 8 : 2,
          gl.capabilities.getMaxAnisotropy(),
        );
        setPlainTop({ map: texture });
      })
      .catch(() => {
        // The table still draws, with a plain black top. Better than nothing.
      })
      .finally(() => {
        if (alive) setBoardDone(true);
      });
    return () => {
      alive = false;
      painted?.dispose();
    };
  }, [gl, high]);
  const sharpest = gl.capabilities.getMaxAnisotropy();

  // ---- the school, and paid ads ----
  const livery = sponsor?.livery ?? null;
  const ownPaint = livery?.cars[driven] ?? null;
  // The school's paint goes on the learner's own car when the school has art
  // for it, a car taken from a lane lesson's line-up too (owner, 2026-11-22).
  const playerWrap = ownPaint ? (simple ? ownPaint.lo : ownPaint.hi) : null;
  const lineModels = React.useMemo(() => {
    const ids = new Set<BoardCarId>();
    (challenge?.otherCars ?? []).forEach((other, i) => {
      if (other.school) ids.add(modelBeside(driven, other.car, i));
    });
    (extraCars ?? []).forEach((extra) => {
      if (extra.school) ids.add(extra.car);
    });
    return [...ids].sort().join(",");
  }, [challenge, extraCars, driven]);
  // With its paint, the school's name board on the roof.
  const schoolRoof = React.useMemo<RoofArt | null>(
    () =>
      (ownPaint || (livery && lineModels)) && sponsor?.topBoard
        ? { spec: sponsor.topBoard, src: sponsor.topBoard.src }
        : null,
    [ownPaint, livery, lineModels, sponsor],
  );

  // Paid ads (owner, 2026-12-03), for a learner shown promotions only (no
  // pass running): one touch per task (`~/lib/promos/scene-ad`), either the
  // roof boards of the cars standing on the roads (never the learner's
  // own, never a car in a school's paint) or the classroom's banner when
  // no school hangs its own there. `?promos=off` shows none, and nor does
  // a still.
  const entitlement = useEntitlement();
  const promoList = usePromos();
  const adCars = React.useMemo(
    () => ({
      others: (challenge?.otherCars ?? []).map(
        (o) => !o.flipped && !(o.school && livery),
      ),
      extras: (extraCars ?? []).map((e) => !e.flipped && !(e.school && livery)),
    }),
    [challenge, extraCars, livery],
  );
  const hasAdCars = adCars.others.some(Boolean) || adCars.extras.some(Boolean);
  const visit = visitOf(challenge ?? NO_TASK);
  const boardAd = React.useMemo(() => {
    const places: PromoSlot[] = [];
    if (hasAdCars) places.push("roof_board");
    if (!sponsor?.room) places.push("board_room_banner");
    return pickSceneAd(promoList, {
      places,
      sees: seesPromotions(entitlement),
      off: promosOffInAddress() || still,
      roll: visit.roll,
    });
  }, [promoList, entitlement, hasAdCars, sponsor, visit, still]);
  const adTop =
    boardAd?.slot === "roof_board" ? (boardAd.promo.topBoard ?? null) : null;
  const adRoof = React.useMemo<RoofArt | null>(
    () => (adTop ? { spec: adTop, src: adTop.src } : null),
    [adTop],
  );
  const adBanner =
    boardAd?.slot === "board_room_banner"
      ? (boardAd.promo.banner?.src ?? null)
      : null;

  // The school the next task will show: its pictures are fetched quietly
  // into the cache the cars read, once this drive is over (warming waits
  // while a drive is live).
  React.useEffect(() => {
    if (!sponsor) return;
    const timer = window.setTimeout(() => {
      const next = nextSchool();
      if (!next) return;
      const art = next.livery?.cars[driven];
      warmFiles(
        [drivenSrc],
        [
          art && (simple ? art.lo : art.hi),
          next.topBoard?.src,
          next.room && (simple ? next.room.banner.lo : next.room.banner.hi),
          next.room?.posters.logo,
          next.room?.posters.lessons,
          next.logo.mono,
        ].filter((url): url is string => Boolean(url)),
      );
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [sponsor, driven, drivenSrc, simple]);

  // ---- the cars ----
  const taskKey = keyOf(challenge);
  const parkingLayout = useParkingLayout();
  const bodiesKey = `${taskKey}:${keyOf(parkingLayout)}:${challenge?.otherCars.length ?? 0}`;
  const lookOf = (wrap: string | null, roof: RoofArt | null) =>
    `${wrap ?? ""}|${roof?.src ?? ""}`;

  const player = React.useMemo(() => {
    const roof = ownPaint ? schoolRoof : null;
    return {
      base: livery && ownPaint ? livery.base : (paint ?? CAR_COLORS.player),
      wrap: playerWrap,
      roof,
      look: lookOf(playerWrap, roof),
    };
  }, [livery, ownPaint, paint, playerWrap, schoolRoof]);

  const others = React.useMemo<CarSpec[]>(
    () =>
      (challenge?.otherCars ?? []).map((other, i) => {
        const model = modelBeside(driven, other.car, i);
        const ad = Boolean(adRoof) && adCars.others[i] === true;
        const school = Boolean(other.school && livery);
        // Always the 1024 px paint on a line-up car: only ever seen from
        // the board's own view (docs/schools/media.md, "Graphics memory").
        const wrap = school ? (livery?.cars[model]?.lo ?? null) : null;
        const roof = ad ? adRoof : school ? schoolRoof : null;
        return {
          key: `${taskKey}:${i}:${model}`,
          model,
          base:
            school && livery ? livery.base : (other.paint ?? CAR_COLORS.red),
          wrap,
          roof,
          plate: other.plate ?? "KCZ 718M",
          flipped: Boolean(other.flipped),
          gated: school || ad,
          look: lookOf(wrap, roof),
        };
      }),
    [challenge, driven, adRoof, adCars, livery, schoolRoof, taskKey],
  );
  const extras = React.useMemo<(CarSpec & ExtraCar)[]>(
    () =>
      (extraCars ?? []).map((spot, i) => {
        const ad = Boolean(adRoof) && adCars.extras[i] === true;
        const school = Boolean(spot.school && livery);
        const wrap = school ? (livery?.cars[spot.car]?.lo ?? null) : null;
        const roof = ad ? adRoof : school ? schoolRoof : null;
        return {
          ...spot,
          key: `extra:${i}:${spot.car}`,
          model: spot.car,
          base: school && livery ? livery.base : spot.paint,
          wrap,
          roof,
          flipped: Boolean(spot.flipped),
          gated: school || ad,
          look: lookOf(wrap, roof),
        };
      }),
    [extraCars, adRoof, adCars, livery, schoolRoof],
  );

  // A car is shown once everything it wears has arrived (or will not): its
  // own model, the school's paint and the roof board. Never plain first and
  // painted a second later (owner, 2026-11-22). The loader stays up for the
  // first of it; a slow connection is waited for only so long.
  const [shownLooks, setShownLooks] = React.useState<Record<string, string>>(
    {},
  );
  const report = React.useCallback((id: string, look: string) => {
    setShownLooks((had) => (had[id] === look ? had : { ...had, [id]: look }));
  }, []);
  const playerShown = React.useRef(false);
  playerShown.current = shownLooks.player === player.look;
  const allShown =
    playerShown.current &&
    others.every((one) => !one.gated || shownLooks[one.key] === one.look) &&
    extras.every((one) => !one.gated || shownLooks[one.key] === one.look);
  const [late, setLate] = React.useState(false);
  React.useEffect(() => {
    if (allShown) {
      setLate(false);
      return;
    }
    const timer = window.setTimeout(() => setLate(true), CAR_PATIENCE);
    return () => window.clearTimeout(timer);
  }, [allShown]);
  if (late) playerShown.current = true;
  const carsShown = allShown || late;
  const ready = React.useRef(props.onReady);
  ready.current = props.onReady;
  React.useEffect(() => {
    if (boardDone && carsShown) ready.current?.();
  }, [boardDone, carsShown]);
  // The school's paint went on the car: said once per place per task.
  React.useEffect(() => {
    if (playerShown.current && player.wrap) sponsorShown(sponsor, "car");
  }, [shownLooks, player, sponsor]);
  // A paid ad's roof board on a car standing on the roads, once it shows.
  const adShown = others.some(
    (one) => one.roof === adRoof && adRoof && shownLooks[one.key] === one.look,
  );
  React.useEffect(() => {
    if (
      adShown &&
      boardAd &&
      firstShowing(visit.id, boardAd.promo, "roof_board")
    ) {
      analytics.promoShown({ promo: boardAd.promo.slug, place: "roof_board" });
    }
  }, [adShown, boardAd, visit]);

  const playerParts = React.useRef<CarParts | null>(null);
  const otherParts = React.useRef<React.RefObject<CarParts | null>[]>([]);
  const partsFor = (i: number) =>
    (otherParts.current[i] ??= React.createRef<CarParts | null>());
  const playerGroup = React.useRef<THREE.Group>(null!);
  const otherGroups = React.useRef<(THREE.Group | null)[]>([]);

  // Cars standing in the parking zone, to show what it is for. They are moved
  // about between attempts, and the green box of a parking task with them.
  // In a parking task the parked cars are solid and drawn with the task's
  // own cars, so the ones that only dress the board step aside.
  const parked = React.useMemo(
    () =>
      high
        ? parkedCars(parkingLayout).map((spot, i) => ({
            ...spot,
            model: parkedModel(i, spot.flush),
            paint: PARKED_PAINTS[i % PARKED_PAINTS.length]!,
            plate: PARKED_PLATES[i % PARKED_PLATES.length]!,
          }))
        : [],
    [high, parkingLayout],
  );
  const parkedHidden = Boolean(challenge && hasParkedCars(challenge));

  // ---- marks on the board ----
  const goal = React.useMemo<Goal | null>(() => {
    if (!challenge) return null;
    // Free drive has no green box.
    const box = taskGoalBox(challenge);
    if (!box) return null;
    return {
      x: (box.x0 + box.x1) / 2,
      z: (box.z0 + box.z1) / 2,
      w: box.x1 - box.x0 - 0.6,
      h: box.z1 - box.z0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the box moves with the parked cars
  }, [challenge, parkingLayout]);
  const lines = useStage((s) => s.lines);
  const glow = useStage((s) => s.glow);
  const route = useStage((s) => s.route);
  const playing = useStage((s) => s.playing);
  const chevrons = React.useMemo(() => chevronTexture(), []);
  React.useEffect(() => () => chevrons.dispose(), [chevrons]);
  const stillChevrons = simple || calm;
  const goalMaterial = React.useRef<THREE.MeshBasicMaterial>(null);
  const fenceLight = React.useRef<THREE.MeshBasicMaterial>(null);
  const glowMaterial = React.useRef<THREE.MeshBasicMaterial>(null);
  const holdStrip = React.useRef<THREE.Group>(null);
  const holdMaterial = React.useRef<THREE.MeshBasicMaterial>(null);
  const holdLevel = React.useRef(0);

  // ---- the sun ----
  // The light points at the middle of the board, which is not the origin,
  // until the view says which part of the board its shadows are wanted on.
  const sun = React.useRef<THREE.DirectionalLight>(null);
  React.useEffect(() => {
    const light = sun.current;
    if (!light) return;
    light.target.position.set(CX, 0, CZ);
    light.target.updateMatrixWorld();
    invalidate();
  }, [invalidate]);
  // A step down the ladder: a smaller shadow picture, or none. The old one is
  // thrown away so the next frame makes one of the new size.
  React.useEffect(() => {
    const light = sun.current;
    if (!light) return;
    light.castShadow = shadow > 0;
    if (shadow > 0 && light.shadow.mapSize.x !== shadow) {
      light.shadow.mapSize.set(shadow, shadow);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
    // Fit it afresh on the next frame.
    light.shadow.camera.right = 0;
    invalidate();
  }, [shadow, invalidate]);

  // The camera pad and the lessons ask for a frame when nothing is animating.
  React.useEffect(() => {
    setWake(invalidate);
    setDirectorWake(invalidate);
    return () => {
      setWake(() => {});
      setDirectorWake(() => {});
    };
  }, [invalidate]);
  // Off the clock, one frame is enough to show where things stand.
  React.useEffect(() => {
    invalidate();
  }, [
    driving,
    attempt,
    challenge,
    seat,
    lines,
    glow,
    route,
    playing,
    learning,
    focus,
    extraCars,
    paint,
    invalidate,
  ]);

  const viewFrame = React.useMemo<ViewFrame>(
    () => ({
      pose: null,
      showing: false,
      closeUp: 0,
      x: CX,
      z: CZ,
      dist: 200,
      tilt: 0.8,
      halfH: 0.3,
      halfV: 0.3,
    }),
    [],
  );
  const paused = React.useCallback(() => viewFrame.showing, [viewFrame]);

  // ---- -4: the drive's frame ----
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    // The car waits while the opening turn round it plays.
    setShowing(driving && viewFrame.showing);
    // A route being played back moves the car itself, so the minimap and the
    // camera follow it as they follow a drive.
    const pose = driving ? null : advance(dt);
    viewFrame.pose = pose;
    const parts = playerParts.current;
    // A drive played back ("Watch your drive"): every car where it was.
    const replayed = driving ? null : replayFrame(dt);
    if (replayed) {
      const moved = Math.hypot(replayed.car.x - car.x, replayed.car.z - car.z);
      if (parts && moved < 2) {
        rollWheels(parts, replayed.car.speed < 0 ? -moved : moved);
      }
      Object.assign(car, replayed.car);
      view.others = replayed.others;
      invalidate();
    }
    if (pose) {
      const moved = Math.hypot(pose.x - car.x, pose.z - car.z);
      if (parts && moved < 2)
        rollWheels(parts, pose.reversing ? -moved : moved);
      car.x = pose.x;
      car.z = pose.z;
      car.heading = pose.heading;
      car.speed = 0;
      car.steer = 0;
    }
    if (playing && !stillChevrons) chevrons.offset.x -= dt * 0.9;
  }, -4);

  // ---- -3: the cars on the table, and the marks' pulses ----
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = state.clock.elapsedTime;
    // In a drive the car is drawn between two physics steps, so it is smooth
    // on a screen faster or slower than the physics.
    const at = driving ? shown : car;
    const holder = playerGroup.current;
    holder.position.set(at.x, 0, at.z);
    holder.rotation.y = -at.heading;
    holder.visible = !learning || route !== null;
    const parts = playerParts.current;
    if (parts) {
      if (parts.tail) {
        parts.tail.emissiveIntensity =
          view.braking || view.reversing || viewFrame.pose?.reversing
            ? 2.4
            : 0.5;
      }
      // The wheels roll with the road and the front pair follows the steering.
      if (driving) rollWheels(parts, car.speed * dt);
      steerWheels(parts, car.steer);
    }
    others.forEach((one, i) => {
      const group = otherGroups.current[i];
      const pose = view.others[i] ?? challenge?.otherCars[i];
      if (!group || !pose) return;
      // A car that has been shoved rolls as far as it was pushed.
      const moved = Math.hypot(
        pose.x - group.position.x,
        pose.z - group.position.z,
      );
      const wheels = otherParts.current[i]?.current;
      if (driving && moved < 1 && !one.flipped && wheels) {
        rollWheels(wheels, moved);
      }
      group.position.set(pose.x, 0, pose.z);
      group.rotation.y = -pose.heading;
    });
    if (goalMaterial.current) {
      goalMaterial.current.opacity = 0.34 + 0.12 * Math.sin(t * 3);
    }
    if (fenceLight.current) {
      fenceLight.current.opacity = 0.55 + 0.2 * Math.sin(t * 3);
    }
    if (glowMaterial.current) {
      glowMaterial.current.opacity = 0.3 + 0.12 * Math.sin(t * 3);
    }
    // The lane that lane assist is holding, lit a little way ahead of the
    // car. It fades when the stick points somewhere else: the learner has
    // the wheel.
    holdLevel.current +=
      ((driving ? view.hold : 0) - holdLevel.current) * (1 - Math.exp(-dt * 8));
    if (holdStrip.current && holdMaterial.current) {
      holdStrip.current.visible = holdLevel.current > 0.02;
      holdStrip.current.position.set(view.aimX, 0.045, view.aimZ);
      holdStrip.current.rotation.y = -view.along;
      holdMaterial.current.opacity = 0.15 * holdLevel.current;
    }
  }, -3);

  // ---- the plates: a school's logo engraved on them ----
  const [engraved, setEngraved] = React.useState<THREE.Texture | null>(null);
  // The classroom the cars' paint reflects (high tier, `Reflections`).
  const [room, setRoom] = React.useState<THREE.Texture | null>(null);

  // The double tap on the table, unless it landed on the stick's band.
  const onDoubleClick = React.useCallback(
    (event: { nativeEvent: MouseEvent }) => {
      const band = useStickHud.getState();
      if (band.active && band.layout) {
        const y = event.nativeEvent.clientY;
        if (y >= band.layout.band.y0) return;
      }
      doubleTap(driving);
    },
    [driving],
  );

  // The stick takes a thumb: the view's controls let go of it.
  const controls = useThree((s) => s.controls);
  const onGrab = React.useCallback(
    (held: boolean) => {
      if (controls && "enabled" in controls) controls.enabled = !held;
    },
    [controls],
  );

  const mirrorTarget = useFBO(MIRROR_PX.width, MIRROR_PX.height);
  const pickable = React.useMemo(
    () =>
      (extraCars ?? []).flatMap((spot) =>
        spot.pick ? [{ id: spot.pick, x: spot.x, z: spot.z }] : [],
      ),
    [extraCars],
  );
  const drivenSize = React.useMemo(() => sizeOf(driven), [driven]);
  const otherSizes = React.useMemo(
    () =>
      (challenge?.otherCars ?? []).map((other, i) => {
        const { length, width, height } = sizeOf(
          modelBeside(driven, other.car, i),
        );
        return { length, width, height };
      }),
    [challenge, driven],
  );

  return (
    <CarReflection value={room}>
      <BoardKeys>
        <DevProbe name="board" allPasses />
        <color attach="background" args={[ROOM_COLOUR]} />
        <fog attach="fog" args={[ROOM_COLOUR, 520, 1200]} />
        <hemisphereLight args={["#dfeaff", "#6a7a4a", high ? 0.6 : 1.25]} />
        {/* Sun through a window: one warm light from over the left shoulder. */}
        <directionalLight
          ref={sun}
          position={[CX + SUN_OFFSET.x, SUN_OFFSET.y, CZ + SUN_OFFSET.z]}
          intensity={high ? 3.1 : 2.3}
          color="#fff0d6"
          shadow-camera-near={30}
          shadow-camera-far={760}
          shadow-bias={-0.0004}
        />
        <Reflections
          high={high}
          take={`${sponsor?.id ?? "none"}:${boardDone && carsShown ? 1 : 0}`}
          onRoom={setRoom}
        />

        <TableTop
          tier={tier}
          plain={plainTop}
          engraved={engraved}
          onDoubleClick={onDoubleClick}
        />
        {paintShapes && (
          <BoardPaint
            paint={paintShapes}
            shadows={high}
            anisotropy={Math.min(high ? 8 : 4, sharpest)}
          />
        )}
        {sponsor && (
          <Quietly key={sponsor.id}>
            <React.Suspense fallback={null}>
              <SchoolBrass
                logoUrl={sponsor.logo.mono}
                onEngraved={setEngraved}
                onShown={() => {
                  sponsorShown(sponsor, "plate");
                  sponsorShown(sponsor, "board");
                  invalidate();
                }}
              />
            </React.Suspense>
          </Quietly>
        )}
        <group onDoubleClick={onDoubleClick}>
          <Room
            school={sponsor}
            adBanner={sponsor?.room ? null : adBanner}
            small={simple}
            onSchoolHung={() => sponsorShown(sponsor, "room")}
            onAdHung={() => {
              if (
                boardAd &&
                boardAd.slot === "board_room_banner" &&
                firstShowing(visit.id, boardAd.promo, "board_room_banner")
              ) {
                analytics.promoShown({
                  promo: boardAd.promo.slug,
                  place: "board_room_banner",
                });
              }
            }}
          />
        </group>

        {parked.map((spot, i) => (
          <group
            key={`parked:${keyOf(parkingLayout)}:${i}`}
            position={[spot.x, 0, spot.z]}
            rotation-y={-spot.heading}
            visible={!parkedHidden}
          >
            <BoardCar
              model={srcOf(spot.model)}
              standIn={drivenSrc}
              base={spot.paint}
              plate={spot.plate}
              simple={simple}
            />
          </group>
        ))}
        {extras.map((spot) => (
          <group
            key={spot.key}
            position={[spot.x, 0, spot.z]}
            rotation-y={-spot.heading}
          >
            <BoardCar
              model={srcOf(spot.model)}
              standIn={spot.gated ? undefined : drivenSrc}
              base={spot.base}
              wrap={spot.wrap}
              roof={spot.roof}
              plate={spot.plate}
              simple={simple}
              flipped={spot.flipped}
              onShown={() => report(spot.key, spot.look)}
            />
          </group>
        ))}

        {goal && <GoalPlane ref={goalMaterial} goal={goal} />}
        {goal && <FinishFence ref={fenceLight} goal={goal} />}
        <HoldStrip ref={holdStrip} material={holdMaterial} />
        <Ribbons lines={lines} chevrons={chevrons} />
        {glow && <Glow ref={glowMaterial} box={glow} />}

        {others.map((one, i) => (
          <group
            key={one.key}
            ref={(group) => {
              otherGroups.current[i] = group;
            }}
          >
            <BoardCar
              model={srcOf(one.model)}
              standIn={one.gated ? undefined : drivenSrc}
              base={one.base}
              wrap={one.wrap}
              roof={one.roof}
              plate={one.plate}
              simple={simple}
              flipped={one.flipped}
              parts={partsFor(i)}
              onShown={() => report(one.key, one.look)}
            />
          </group>
        ))}
        <group ref={playerGroup}>
          <BoardCar
            model={drivenSrc}
            base={player.base}
            wrap={player.wrap}
            roof={player.roof}
            plate="KDR 254U"
            simple={simple}
            parts={playerParts}
            onShown={() => report("player", player.look)}
            onModelFailed={() =>
              analytics.boardLoadFailed({ reason: "models", tier })
            }
          />
        </group>

        {/* Rapier compiles before its world mounts: the table shows meanwhile,
          and the car waits on its start line. */}
        <React.Suspense fallback={null}>
          <BoardPhysics
            challenge={challenge}
            driven={driven}
            bodiesKey={bodiesKey}
            driving={drivingRef}
          />
        </React.Suspense>
        <BoardView
          driving={driving}
          attempt={attempt}
          seat={seat}
          focus={focus}
          sweep={sweep}
          calm={calm}
          challenge={challenge}
          goal={goal}
          drivenSize={drivenSize}
          otherSizes={otherSizes}
          playerShown={playerShown}
          pickable={pickable}
          sun={sun}
          frame={viewFrame}
          invalidate={invalidate}
        />
        <ViewKeys driving={driving} seat={seat} />
        {props.adapt && (
          // Whenever the board draws without stopping, a stretch under about
          // 26 frames a second goes down a step (shadows first, sharpness
          // last) and one over 50 climbs back (`quality.ts`). The opening
          // close-up is not the board's work: it does not count.
          <QualityWatch adapt={props.adapt} paused={paused} />
        )}
        {high && <MirrorCamera target={mirrorTarget} enabled={driving} />}
        <DriveHud simple={simple} calm={calm} onGrab={onGrab}>
          {high && <MirrorInset target={mirrorTarget} />}
        </DriveHud>
      </BoardKeys>
    </CarReflection>
  );
}
