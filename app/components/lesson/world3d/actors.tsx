/**
 * Everyone who moves in a theory scene, each played from its run at the
 * scene clock's moment (`poseAt`): where it is from its track, the rest of
 * its pose from the physics (`LiveRun.poses`).
 *
 *  - A vehicle is the Model Town Board's own car (`<BoardCar>`): its
 *    wheels turn as the physics turned them (locked in a skid), the front
 *    pair steers by the physics' lock, the body rides on its springs
 *    (dives, squats, leans), its brake lamps light when it brakes.
 *  - A person plays a walk while they move, an idle while they stand
 *    (drei's `useAnimations` on a skinned copy).
 *  - A boda boda is a motorbike with a rider astride, leaning into a bend.
 *  - A ball rolls; a cow walks.
 *
 * Every frame only moves refs (`docs/3d.md`, rule 4). What every copy
 * shares (the lamps' and the boda's geometry and materials, the soft
 * shadow's picture) is made once here and mounted with `dispose={null}`.
 */
import { useAnimations } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { BoardCar } from "~/components/board/table/board-car";
import {
  type CarParts,
  rollLimit,
  steerWheels,
} from "~/components/board/table/car-parts";
import { seatRider } from "~/components/lesson/world3d/rider-pose";
import { BOARD_CARS } from "~/lib/board/cars";
import type { BoardTier } from "~/lib/board/quality";
import { carModel } from "~/lib/lesson/car-mix";
import {
  type ActorKind,
  KIND,
  METRE,
  restHeight,
} from "~/lib/lesson/sim/drive";
import type { Track } from "~/lib/lesson/sim/track";
import { useAnyModel } from "~/lib/three/use-model";

import { canvasTexture } from "./canvas-texture";
import {
  MIXABLE,
  PEOPLE,
  type PersonName,
  type VehicleName,
  VEHICLES,
} from "./catalog";
import { fitOf, HAS_BODA_BIKE } from "./fit";
import { useYouLivery, type YouLook } from "./livery";
import { BodaBike } from "./models";
import { watchBody, WATCHING } from "./overlap-watch";
import { emptyPose, poseAt } from "./sample";

export type Clock = { now: () => number };

/** Scene units in a metre for the scene being drawn (street scenes: 9.9). */
export const SceneMetre = React.createContext(METRE);

/**
 * Which scene this is (its page and block), for the cars it picks
 * (`lib/lesson/car-mix.ts`): the same scene, the same cars, every time.
 */
export const SceneSeed = React.createContext("");

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

// ---- shared by every copy ----------------------------------------------------

let blob: { texture: THREE.Texture; material: THREE.Material } | null = null;
/** A soft shadow under a vehicle or a person: a radial fade, drawn once. */
function blobShared() {
  if (blob) return blob;
  const texture = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  blob = { texture, material };
  return blob;
}
/** One square, scaled to each shadow's size. */
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

/** A soft shadow on the road under something `length` by `width` (m). */
export function BlobShadow({
  length,
  width,
}: {
  length: number;
  width: number;
}) {
  return (
    <mesh
      geometry={UNIT_PLANE}
      material={blobShared().material}
      rotation-x={-Math.PI / 2}
      position-y={0.012}
      scale={[width * 1.25, length * 1.15, 1]}
      renderOrder={1}
      dispose={null}
    />
  );
}

/** A vehicle's indicators on one side, blinking from `from` to `to` (s). */
export type Indicator = { side: "left" | "right"; from: number; to: number };

/** How fast indicators blink (s on, s off), and their amber. */
const BLINK = 0.36;
// Larger than life: a phone shows a car a few dozen pixels long.
const LAMP = new THREE.SphereGeometry(0.17, 12, 8);
const AMBER = new THREE.MeshBasicMaterial({
  color: "#ffa21a",
  toneMapped: false,
});

/**
 * The indicator lamps on one side of a vehicle (its front and back corners
 * and a side repeater by the front wheel), in metres from its middle in its
 * own frame (nose down −z, its left −x), at `high` above the ground.
 */
const IndicatorSide = React.forwardRef<
  THREE.Group,
  {
    side: "left" | "right";
    halfLength: number;
    halfWidth: number;
    high: number;
  }
>(function IndicatorSide({ side, halfLength, halfWidth, high }, ref) {
  const out = side === "left" ? -1 : 1;
  const spots: [number, number][] = [
    [out * (halfWidth - 0.12), -halfLength + 0.1],
    [out * (halfWidth - 0.12), halfLength - 0.1],
    [out * (halfWidth + 0.02), -halfLength * 0.55],
  ];
  return (
    <group ref={ref} visible={false}>
      {spots.map(([x, z]) => (
        <mesh
          key={`${x}:${z}`}
          geometry={LAMP}
          material={AMBER}
          position={[x, high, z]}
          dispose={null}
        />
      ))}
    </group>
  );
});

/** The board's cars point their nose down −z: a heading θ on the flat is this turn. */
const yawOf = (heading: number) => -(heading + Math.PI / 2);

// ---- a vehicle ------------------------------------------------------------------

export function Vehicle({
  name,
  kind,
  track,
  pose,
  clock,
  tier,
  ground = () => 0,
  signals,
  who,
}: {
  name: VehicleName;
  kind: ActorKind;
  track: Track;
  pose?: readonly number[];
  clock: Clock;
  tier: BoardTier;
  ground?: (x: number, z: number) => number;
  signals?: readonly Indicator[];
  /** Which of the scene's cast it is (its id), for the model it gets. */
  who?: string;
}) {
  const spec = VEHICLES[name];
  // A different car scene to scene (owner, 2026-12-04), its paint kept;
  // light phones keep the usual model (`car-mix.ts`).
  const seed = React.useContext(SceneSeed);
  const carId = carModel({
    usual: spec.car,
    mixable: MIXABLE.has(name),
    mixed: tier !== "low",
    seed,
    who: who ?? name,
  });
  const car = BOARD_CARS.find((c) => c.id === carId) ?? BOARD_CARS[0];
  const gltf = useAnyModel(car.src);
  // Its size, read off the loaded model (the cache's, never changed).
  const made = React.useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    // Drawn exactly as long as the physics' body (`KIND`), so what touches
    // on screen is what collided, and nothing seems to pass into anything.
    const fit = KIND[kind].length / Math.max(size.z, 1e-3);
    return {
      fit,
      length: size.z * fit,
      width: size.x * fit,
      // Indicators at the drawn body's corners (the model's middle is not
      // always its origin), riding with the body.
      lamps: {
        x: centre.x * fit,
        z: centre.z * fit,
        halfLength: (size.z * fit) / 2,
        halfWidth: (size.x * fit) / 2,
        high: (box.min.y + size.y * 0.42) * fit,
      },
    };
  }, [gltf, kind]);
  // The board's own car: its wheels and lamps handed over in `parts`.
  const parts = React.useRef<CarParts | null>(null);
  const holder = React.useRef<THREE.Group>(null!);
  const body = React.useRef<THREE.Group>(null!);
  const left = React.useRef<THREE.Group>(null!);
  const right = React.useRef<THREE.Group>(null!);
  // Blinking while the scene stands still (a freeze): ask for its frames.
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    if (!signals?.length) return;
    const id = window.setInterval(invalidate, (BLINK * 1000) / 2);
    return () => window.clearInterval(id);
  }, [signals, invalidate]);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef({
    spin: null as number | null,
    x: 0,
    z: 0,
    set: false,
  });
  const rest = restHeight(kind);
  React.useEffect(
    () => (WATCHING ? watchBody(holder.current, kind, name) : undefined),
    [made, kind, name],
  );

  useFrame(({ clock: wall }) => {
    const group = holder.current;
    const p = poseAt(track, pose, clock.now(), scratch.current, metre);
    group.visible = p.opacity > 0.5;
    group.position.set(p.x, ground(p.x, p.z), p.z);
    group.rotation.y = yawOf(p.heading);
    // The sprung body: its height on the springs, pitch and roll.
    body.current.position.y =
      p.height === null ? 0 : clamp(p.height - rest, -0.08, 0.08);
    body.current.rotation.x = clamp(p.pitch, -0.06, 0.06);
    body.current.rotation.z = clamp(p.roll, -0.06, 0.06);
    // The wheels: as the physics turned them, or by the road travelled.
    const was = last.current;
    const car = parts.current;
    let turn = 0;
    if (was.set) {
      if (p.spin !== null && was.spin !== null) {
        turn = p.spin - was.spin;
      } else {
        const fwd =
          (p.x - was.x) * Math.cos(p.heading) +
          (p.z - was.z) * Math.sin(p.heading);
        turn = -fwd / (car?.wheelRadius ?? 0.31);
      }
    }
    was.spin = p.spin;
    was.x = p.x;
    was.z = p.z;
    was.set = true;
    if (car) {
      // Never more than 0.3 of a spoke's repeat a frame (`rollLimit`).
      const most = rollLimit(car);
      for (const wheel of car.wheels) {
        wheel.rotation.x += clamp(turn, -most, most);
      }
      steerWheels(car, p.steer);
      if (car.tail) car.tail.emissiveIntensity = p.braking ? 2.6 : 0.5;
    }
    if (signals?.length) {
      const t = clock.now();
      const lit = Math.floor(wall.elapsedTime / BLINK) % 2 === 0;
      for (const [side, lamps] of [
        ["left", left.current],
        ["right", right.current],
      ] as const) {
        lamps.visible =
          lit &&
          signals.some((s) => s.side === side && t >= s.from && t <= s.to);
      }
    }
  });

  return (
    <>
      <group ref={holder}>
        <group ref={body} scale={made.fit}>
          {name === "you" ? (
            // The learner's car wears the visit's livery (the scene has
            // waited for it).
            <YouCar
              model={car.src}
              carId={car.id}
              base={spec.paint}
              tier={tier}
              parts={parts}
            />
          ) : (
            <BoardCar
              model={car.src}
              base={spec.paint}
              plate="KCZ 718M"
              simple={tier === "low"}
              receiveShadow={false}
              parts={parts}
              blob={false}
            />
          )}
        </group>
        {tier === "low" ? (
          <BlobShadow length={made.length} width={made.width} />
        ) : null}
        <group position={[made.lamps.x, 0, made.lamps.z]}>
          <IndicatorSide
            ref={left}
            side="left"
            halfLength={made.lamps.halfLength}
            halfWidth={made.lamps.halfWidth}
            high={made.lamps.high}
          />
          <IndicatorSide
            ref={right}
            side="right"
            halfLength={made.lamps.halfLength}
            halfWidth={made.lamps.halfWidth}
            high={made.lamps.high}
          />
        </group>
      </group>
    </>
  );
}

/** The learner's car, in the visit's livery once it is in. */
function YouCar({
  model,
  carId,
  base,
  tier,
  parts,
}: {
  model: string;
  carId: (typeof BOARD_CARS)[number]["id"];
  base: string;
  tier: BoardTier;
  parts: React.RefObject<CarParts | null>;
}) {
  const look: YouLook = useYouLivery({ base, tier, carId });
  return (
    <BoardCar
      model={model}
      base={look.base}
      wrap={look.wrap}
      roof={look.roof}
      plate="KDR 254U"
      simple={tier === "low"}
      receiveShadow={false}
      parts={parts}
      blob={false}
    />
  );
}

// ---- a person -------------------------------------------------------------------

/** A person: walks while they move, stands while they wait. */
export function Person({
  name,
  track,
  clock,
  tier,
  ground = () => 0,
  standing,
}: {
  name: PersonName;
  track: Track;
  clock: Clock;
  tier: BoardTier;
  ground?: (x: number, z: number) => number;
  /** A person who only stands (an onlooker): no track to read. */
  standing?: boolean;
}) {
  const spec = PEOPLE[name];
  const gltf = useAnyModel(spec.src);
  // A skinned model's copy needs its own skeleton.
  const model = React.useMemo(() => {
    const copy = cloneSkinned(gltf.scene);
    copy.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) {
        n.castShadow = tier === "high";
        n.receiveShadow = false;
      }
    });
    return copy;
  }, [gltf, tier]);
  const fit = React.useMemo(
    () => fitOf(model, { height: spec.height }),
    [model, spec.height],
  );
  const group = React.useRef<THREE.Group>(null!);
  const { actions } = useAnimations(gltf.animations, group);
  const walk = actions[spec.clips.walk] ?? null;
  const idle = actions[spec.clips.idle] ?? null;
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const state = React.useRef({
    playing: null as "walk" | "idle" | null,
    x: NaN,
    z: NaN,
    speed: 0,
    facing: 0,
  });
  React.useEffect(
    () => (WATCHING ? watchBody(group.current, "walker", name) : undefined),
    [name],
  );
  // A new copy starts from standing.
  React.useEffect(() => {
    state.current.playing = null;
  }, [walk, idle]);

  useFrame((_, delta) => {
    const p = poseAt(track, undefined, clock.now(), scratch.current, metre);
    const s = state.current;
    const dt = Math.max(0, Math.min(delta, 0.1));
    if (!Number.isNaN(s.x) && dt > 0) {
      // As fast as they are seen to move (so legs keep time in slow motion).
      const pace = Math.hypot(p.x - s.x, p.z - s.z) / dt;
      s.speed += (pace - s.speed) * (1 - Math.exp(-dt * 8));
    }
    if (Number.isNaN(s.x)) s.facing = p.heading;
    // A person turns smoothly to the way the track heads.
    let turn = p.heading - s.facing;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    s.facing += turn * (dt > 0 ? 1 - Math.exp(-dt * 10) : 1);
    s.x = p.x;
    s.z = p.z;
    const g = group.current;
    g.visible = p.opacity > 0.5;
    g.position.set(p.x, ground(p.x, p.z), p.z);
    // The people's models face +z.
    g.rotation.y = Math.PI / 2 - s.facing;
    const want: "walk" | "idle" | null =
      !standing && s.speed > 0.25 && walk ? "walk" : idle ? "idle" : null;
    if (want && want !== s.playing) {
      const next = want === "walk" ? walk! : idle!;
      const prev = s.playing === "walk" ? walk : s.playing ? idle : null;
      next.reset().play();
      if (prev) next.crossFadeFrom(prev, 0.25, false);
      s.playing = want;
    }
    if (walk) walk.timeScale = clamp(s.speed / 1.3, 0.6, 2.2);
  });

  return (
    <group ref={group}>
      <group scale={fit.scale}>
        <primitive object={model} position={fit.offset} />
      </group>
      {tier === "low" ? <BlobShadow length={0.7} width={0.7} /> : null}
    </group>
  );
}

// ---- a boda boda ----------------------------------------------------------------

const BODA_DARK = new THREE.MeshStandardMaterial({
  color: "#16181d",
  roughness: 0.7,
});
const BODA_RED = new THREE.MeshStandardMaterial({
  color: "#b8141b",
  roughness: 0.35,
  metalness: 0.2,
});
const BODA_STEEL = new THREE.MeshStandardMaterial({
  color: "#9ba1a9",
  roughness: 0.3,
  metalness: 0.8,
});
const BODA_PARTS = {
  wheel: new THREE.TorusGeometry(0.29, 0.075, 10, 24),
  hub: new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12),
  tank: new THREE.BoxGeometry(0.3, 0.26, 0.62),
  seat: new THREE.BoxGeometry(0.28, 0.1, 0.6),
  engine: new THREE.BoxGeometry(0.26, 0.28, 0.4),
  fork: new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8),
  bars: new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8),
  tail: new THREE.BoxGeometry(0.12, 0.06, 0.04),
};

/**
 * The motorbike made by hand, for when the real one (Pulsar 135, CC BY) is
 * not built: its ~10 parts, nose down −z, sizes in metres. Its wheels'
 * refs come back for the frame to roll them.
 */
function HandMadeBike({
  wheels,
  lamp,
}: {
  wheels: React.RefObject<(THREE.Mesh | null)[]>;
  lamp: React.Ref<THREE.MeshStandardMaterial>;
}) {
  return (
    <>
      {[-0.68, 0.66].map((z, i) => (
        <mesh
          key={z}
          ref={(m) => {
            wheels.current[i] = m;
          }}
          geometry={BODA_PARTS.wheel}
          material={BODA_DARK}
          position={[0, 0.33, z]}
          rotation-y={Math.PI / 2}
          dispose={null}
        >
          <mesh
            geometry={BODA_PARTS.hub}
            material={BODA_STEEL}
            rotation-z={Math.PI / 2}
            dispose={null}
          />
        </mesh>
      ))}
      <mesh
        geometry={BODA_PARTS.tank}
        material={BODA_RED}
        position={[0, 0.72, -0.18]}
        dispose={null}
      />
      <mesh
        geometry={BODA_PARTS.seat}
        material={BODA_DARK}
        position={[0, 0.8, 0.32]}
        dispose={null}
      />
      <mesh
        geometry={BODA_PARTS.engine}
        material={BODA_STEEL}
        position={[0, 0.42, 0]}
        dispose={null}
      />
      <mesh
        geometry={BODA_PARTS.fork}
        material={BODA_STEEL}
        position={[0, 0.68, -0.6]}
        rotation-x={-0.35}
        dispose={null}
      />
      <mesh
        geometry={BODA_PARTS.bars}
        material={BODA_DARK}
        position={[0, 1.02, -0.5]}
        rotation-z={Math.PI / 2}
        dispose={null}
      />
      <mesh geometry={BODA_PARTS.tail} position={[0, 0.78, 1.0]} dispose={null}>
        {/* Its own: it lights when the boda brakes. */}
        <meshStandardMaterial
          ref={lamp}
          color="#ff3b30"
          emissive="#ff2a1f"
          emissiveIntensity={0.4}
        />
      </mesh>
    </>
  );
}

/** A rider astride: the man's model, his idle pose's first frame, seated. */
function useRider() {
  const gltf = useAnyModel(PEOPLE.man.src);
  return React.useMemo(() => {
    const rider = cloneSkinned(gltf.scene);
    // A pose, not an animation: the idle clip's first frame, sampled once
    // (nothing plays), then the legs and arms set astride.
    const idle = gltf.animations.find((a) => a.name === PEOPLE.man.clips.idle);
    if (idle) {
      const pose = new THREE.AnimationMixer(rider);
      pose.clipAction(idle).play();
      pose.update(0);
      pose.stopAllAction();
      pose.uncacheRoot(rider);
    }
    rider.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rider);
    const scale = 1.72 / Math.max(box.getSize(new THREE.Vector3()).y, 0.001);
    const hips = seatRider(rider);
    return {
      rider,
      scale,
      position: [
        0,
        0.92 - (hips ? hips.y * scale : 0.5),
        0.3 + (hips ? hips.z * scale : 0),
      ] as [number, number, number],
    };
  }, [gltf]);
}

/** A boda boda: a motorbike with a rider astride, leaning into a bend. */
export function Boda({
  track,
  pose,
  clock,
  tier,
}: {
  track: Track;
  pose?: readonly number[];
  clock: Clock;
  tier: BoardTier;
}) {
  const rider = useRider();
  const group = React.useRef<THREE.Group>(null!);
  const body = React.useRef<THREE.Group>(null!);
  const wheels = React.useRef<(THREE.Mesh | null)[]>([]);
  const lamp = React.useRef<THREE.MeshStandardMaterial>(null);
  React.useEffect(() => {
    rider.rider.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) n.castShadow = tier === "high";
    });
  }, [rider, tier]);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef({ x: 0, z: 0, set: false });
  React.useEffect(
    () => (WATCHING ? watchBody(group.current, "boda", "boda") : undefined),
    [],
  );

  useFrame(() => {
    const p = poseAt(track, pose, clock.now(), scratch.current, metre);
    const g = group.current;
    g.visible = p.opacity > 0.5;
    g.position.set(p.x, 0, p.z);
    g.rotation.y = yawOf(p.heading);
    body.current.rotation.x = clamp(p.pitch, -0.05, 0.05);
    // A rider leans into the bend (the physics' roll for a boda).
    body.current.rotation.z = clamp(-p.roll, -0.45, 0.45);
    const was = last.current;
    if (was.set) {
      const fwd =
        (p.x - was.x) * Math.cos(p.heading) +
        (p.z - was.z) * Math.sin(p.heading);
      for (const wheel of wheels.current) {
        if (wheel) wheel.rotation.x -= clamp(fwd / 0.36, -0.6, 0.6);
      }
    }
    was.x = p.x;
    was.z = p.z;
    was.set = true;
    if (lamp.current) lamp.current.emissiveIntensity = p.braking ? 2.6 : 0.4;
  });
  return (
    <group ref={group}>
      <group ref={body}>
        {/* The real motorbike when built (its own wheels and lamps). */}
        {HAS_BODA_BIKE ? (
          <BodaBike tier={tier} />
        ) : (
          <HandMadeBike wheels={wheels} lamp={lamp} />
        )}
        <primitive
          object={rider.rider}
          scale={rider.scale}
          rotation-y={Math.PI}
          position={rider.position}
        />
      </group>
      {tier === "low" ? <BlobShadow length={2} width={0.7} /> : null}
    </group>
  );
}

// ---- a ball ----------------------------------------------------------------------

/** A football: rolls along its track. */
export function Ball({ track, clock }: { track: Track; clock: Clock }) {
  const mesh = React.useRef<THREE.Mesh>(null);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef({ x: 0, z: 0, set: false });
  useFrame(() => {
    const p = poseAt(track, undefined, clock.now(), scratch.current, metre);
    const m = mesh.current;
    if (!m) return;
    m.position.set(p.x, 0.11, p.z);
    const was = last.current;
    if (was.set) {
      m.rotation.z -= (p.x - was.x) / 0.11;
      m.rotation.x += (p.z - was.z) / 0.11;
    }
    was.x = p.x;
    was.z = p.z;
    was.set = true;
  });
  return (
    <mesh ref={mesh} castShadow>
      <icosahedronGeometry args={[0.11, 2]} />
      <meshStandardMaterial color="#f2f2ee" roughness={0.5} flatShading />
    </mesh>
  );
}
