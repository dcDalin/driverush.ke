/**
 * Everyone who moves in a theory scene, each played from its run at the
 * scene clock's moment (`poseAt`): where it is from its track, the rest of
 * its pose from the physics (`SimResult.poses`).
 *
 *  - A vehicle is the Model Town Board's own car (`carFromGltf`): its
 *    wheels turn as the physics turned them (locked in a skid), the front
 *    pair steers by the physics' lock, the body rides on its springs
 *    (dives, squats, leans), its brake lamps light when it brakes.
 *  - A person plays a walk while they move, an idle while they stand.
 *  - A boda boda is a motorbike with a rider astride, leaning into a bend.
 *  - A ball rolls; a cow walks.
 */
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { carFromGltf } from "~/components/board/car-glb";
import type { CarModel } from "~/components/board/car-model";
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
import { SturdyGLTFLoader } from "~/lib/sturdy-loaders";

import {
  MIXABLE,
  PEOPLE,
  type PersonName,
  type VehicleName,
  VEHICLES,
} from "./catalog";
import { YouLivery } from "./livery";
import { useBodaBike } from "./models";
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

/** The front wheels turn less than a real lock, so they stay in the arches. */
const MAX_STEER = 0.45;
/** The most a wheel turns in a frame, as a share of its pattern's repeat. */
const ROLL_SHARE = 0.3;
const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

export function useGltf(src: string) {
  return useLoader(SturdyGLTFLoader, src, (loader) => {
    (loader as SturdyGLTFLoader).setMeshoptDecoder(MeshoptDecoder);
  });
}

function castShadows(root: THREE.Object3D, on: boolean) {
  root.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      node.castShadow = on;
      node.receiveShadow = false;
    }
  });
}

let blob: THREE.Texture | null = null;
/** A soft shadow under a vehicle or a person: a radial fade, drawn once. */
function blobTexture() {
  if (blob) return blob;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  blob = new THREE.CanvasTexture(c);
  return blob;
}

function blobShadow(length: number, width: number) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.25, length * 1.15),
    new THREE.MeshBasicMaterial({
      map: blobTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  return mesh;
}

/** A vehicle's indicators on one side, blinking from `from` to `to` (s). */
export type Indicator = { side: "left" | "right"; from: number; to: number };

/** How fast indicators blink (s on, s off), and their amber. */
const BLINK = 0.36;

/**
 * The indicator lamps of a vehicle (front and back corners and a side
 * repeater, each side), in metres from its middle in its own frame (nose down −z, its
 * left −x), at `high` above the ground.
 */
function indicatorLamps(halfLength: number, halfWidth: number, high: number) {
  const material = new THREE.MeshBasicMaterial({
    color: "#ffa21a",
    toneMapped: false,
  });
  // Larger than life: a phone shows a car a few dozen pixels long.
  const geometry = new THREE.SphereGeometry(0.17, 12, 8);
  const lamps = { left: new THREE.Group(), right: new THREE.Group() };
  for (const side of ["left", "right"] as const) {
    const out = side === "left" ? -1 : 1;
    // Front and back corners, and the repeater on the side by the front wheel.
    const spots: [number, number][] = [
      [out * (halfWidth - 0.12), -halfLength + 0.1],
      [out * (halfWidth - 0.12), halfLength - 0.1],
      [out * (halfWidth + 0.02), -halfLength * 0.55],
    ];
    for (const [x, z] of spots) {
      const lamp = new THREE.Mesh(geometry, material);
      lamp.position.set(x, high, z);
      lamps[side].add(lamp);
    }
    lamps[side].visible = false;
  }
  return lamps;
}

/** The board's cars point their nose down −z: a heading θ on the flat is this turn. */
const yawOf = (heading: number) => -(heading + Math.PI / 2);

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
  const gltf = useGltf(car.src);
  const made = React.useMemo(() => {
    const model = carFromGltf(gltf.scene, {
      paint: new THREE.Color(spec.paint).getHex(),
      simple: tier === "low",
    });
    castShadows(model, tier === "high");
    const body = new THREE.Group();
    body.add(model);
    const group = new THREE.Group();
    group.add(body);
    // The board's paint and roof board find the car model here.
    group.userData.model = model;
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    // Drawn exactly as long as the physics' body (`KIND`), so what touches
    // on screen is what collided, and nothing seems to pass into anything.
    const fit = KIND[kind].length / Math.max(size.z, 1e-3);
    body.scale.setScalar(fit);
    if (tier === "low") group.add(blobShadow(size.z * fit, size.x * fit));
    // Indicators at the drawn body's corners (the model's middle is not
    // always its origin), in the group's metres, riding with the body.
    const centre = box.getCenter(new THREE.Vector3());
    const lamps = indicatorLamps(
      (size.z * fit) / 2,
      (size.x * fit) / 2,
      (box.min.y + size.y * 0.42) * fit,
    );
    for (const side of [lamps.left, lamps.right]) {
      side.position.set(centre.x * fit, 0, centre.z * fit);
      group.add(side);
    }
    return { group, body, model, lamps };
  }, [gltf, spec.paint, tier, kind]);
  // Blinking while the scene stands still (a freeze): ask for its frames.
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    if (!signals?.length) return;
    const id = window.setInterval(invalidate, (BLINK * 1000) / 2);
    return () => window.clearInterval(id);
  }, [signals, invalidate]);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef<{
    spin: number | null;
    x: number;
    z: number;
  } | null>(null);
  const rest = restHeight(kind);
  React.useEffect(
    () => (WATCHING ? watchBody(made.group, kind, name) : undefined),
    [made, kind, name],
  );

  useFrame(() => {
    const p = poseAt(track, pose, clock.now(), scratch.current, metre);
    const { group, body, model } = made;
    group.visible = p.opacity > 0.5;
    group.position.set(p.x, ground(p.x, p.z), p.z);
    group.rotation.y = yawOf(p.heading);
    // The sprung body: its height on the springs, pitch and roll.
    body.position.y =
      p.height === null ? 0 : clamp(p.height - rest, -0.08, 0.08);
    body.rotation.x = clamp(p.pitch, -0.06, 0.06);
    body.rotation.z = clamp(p.roll, -0.06, 0.06);
    // The wheels: as the physics turned them, or by the road travelled.
    const was = last.current;
    let turn = 0;
    if (was) {
      if (p.spin !== null && was.spin !== null) {
        turn = p.spin - was.spin;
      } else {
        const fwd =
          (p.x - was.x) * Math.cos(p.heading) +
          (p.z - was.z) * Math.sin(p.heading);
        turn = -fwd / ((model as CarModel).userData.wheelRadius ?? 0.31);
      }
    }
    last.current = { spin: p.spin, x: p.x, z: p.z };
    const userData = (model as CarModel).userData;
    const most = ((2 * Math.PI) / (userData.spokes ?? 10)) * ROLL_SHARE;
    for (const wheel of userData.wheels) {
      wheel.rotation.x += clamp(turn, -most, most);
    }
    for (const hub of userData.steering) {
      hub.rotation.y = -clamp(p.steer, -MAX_STEER, MAX_STEER);
    }
    userData.tail.emissiveIntensity = p.braking ? 2.6 : 0.5;
    if (signals?.length) {
      const t = clock.now();
      const lit = Math.floor(performance.now() / 1000 / BLINK) % 2 === 0;
      for (const side of ["left", "right"] as const) {
        made.lamps[side].visible =
          lit &&
          signals.some((s) => s.side === side && t >= s.from && t <= s.to);
      }
    }
  });

  return (
    <>
      <primitive object={made.group} />
      {/* The learner's car wears the visit's livery. */}
      {name === "you" ? (
        <YouLivery
          holder={made.group}
          base={spec.paint}
          tier={tier}
          carId={car.id}
        />
      ) : null}
    </>
  );
}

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
  const gltf = useGltf(spec.src);
  const made = React.useMemo(() => {
    const model = cloneSkinned(gltf.scene);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const scale = spec.height / Math.max(size.y, 0.001);
    const inner = new THREE.Group();
    model.position.set(-centre.x, -box.min.y, -centre.z);
    inner.add(model);
    inner.scale.setScalar(scale);
    const group = new THREE.Group();
    group.add(inner);
    castShadows(group, tier === "high");
    if (tier === "low") group.add(blobShadow(0.7, 0.7));
    const mixer = new THREE.AnimationMixer(model);
    const actions: Partial<Record<"walk" | "idle", THREE.AnimationAction>> = {};
    for (const clip of ["walk", "idle"] as const) {
      const found = gltf.animations.find((a) => a.name === spec.clips[clip]);
      if (found) actions[clip] = mixer.clipAction(found);
    }
    return { group, mixer, actions };
  }, [gltf, spec, tier]);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const state = React.useRef({
    playing: null as "walk" | "idle" | null,
    x: NaN,
    z: NaN,
    speed: 0,
    facing: 0,
    t: NaN,
  });
  React.useEffect(
    () => (WATCHING ? watchBody(made.group, "walker", name) : undefined),
    [made, name],
  );

  useFrame(() => {
    const now = clock.now();
    const p = poseAt(track, undefined, now, scratch.current, metre);
    const s = state.current;
    const dt = Number.isNaN(s.t) ? 0 : now - s.t;
    if (!Number.isNaN(s.x) && dt > 0) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      const pace = d / dt;
      s.speed += (pace - s.speed) * (1 - Math.exp(-dt * 8));
    } else if (dt === 0 && !Number.isNaN(s.x) && p.x === s.x && p.z === s.z) {
      s.speed *= 0.9;
    }
    if (Number.isNaN(s.x)) s.facing = p.heading;
    // A person turns smoothly to the way the track heads.
    let turn = p.heading - s.facing;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    s.facing += turn * (dt > 0 ? 1 - Math.exp(-dt * 10) : 1);
    s.x = p.x;
    s.z = p.z;
    s.t = now;
    const { group, mixer, actions } = made;
    group.visible = p.opacity > 0.5;
    group.position.set(p.x, ground(p.x, p.z), p.z);
    // The people's models face +z.
    group.rotation.y = Math.PI / 2 - s.facing;
    const want: "walk" | "idle" | null =
      !standing && s.speed > 0.25 && actions.walk
        ? "walk"
        : actions.idle
          ? "idle"
          : null;
    if (want && want !== s.playing) {
      const next = actions[want]!;
      const prev = s.playing ? actions[s.playing] : null;
      next.reset().play();
      if (prev) next.crossFadeFrom(prev, 0.25, false);
      s.playing = want;
    }
    if (actions.walk) actions.walk.timeScale = clamp(s.speed / 1.3, 0.6, 2.2);
    mixer.update(Math.max(0, Math.min(dt, 0.1)) || 1 / 60);
  });

  return <primitive object={made.group} />;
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
  const gltf = useGltf(PEOPLE.man.src);
  // The real motorbike (Pulsar 135, CC BY) when built; else one made here.
  const bike = useBodaBike(tier);
  const made = React.useMemo(() => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const dark = new THREE.MeshStandardMaterial({
      color: "#16181d",
      roughness: 0.7,
    });
    const red = new THREE.MeshStandardMaterial({
      color: "#b8141b",
      roughness: 0.35,
      metalness: 0.2,
    });
    const steel = new THREE.MeshStandardMaterial({
      color: "#9ba1a9",
      roughness: 0.3,
      metalness: 0.8,
    });
    const wheels: THREE.Mesh[] = [];
    // Its nose points down −z, as the board's cars do. Sizes in metres.
    for (const z of [-0.68, 0.66]) {
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.29, 0.075, 10, 24),
        dark,
      );
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(0, 0.33, z);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12),
        steel,
      );
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);
      if (!bike) {
        body.add(wheel);
        wheels.push(wheel);
      }
    }
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.62), red);
    tank.position.set(0, 0.72, -0.18);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.6), dark);
    seat.position.set(0, 0.8, 0.32);
    const engine = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.28, 0.4),
      steel,
    );
    engine.position.set(0, 0.42, 0);
    const fork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8),
      steel,
    );
    fork.position.set(0, 0.68, -0.6);
    fork.rotation.x = -0.35;
    const bars = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.7, 8),
      dark,
    );
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 1.02, -0.5);
    const lamp = new THREE.MeshStandardMaterial({
      color: "#ff3b30",
      emissive: "#ff2a1f",
      emissiveIntensity: 0.4,
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.04), lamp);
    tail.position.set(0, 0.78, 1.0);
    if (bike) {
      // The model's own wheels and lamps; the made-up parts stay out.
      body.add(bike.clone(true));
    } else {
      body.add(tank, seat, engine, fork, bars, tail);
    }
    const rider = cloneSkinned(gltf.scene);
    const idle = gltf.animations.find((a) => a.name === PEOPLE.man.clips.idle);
    if (idle) {
      const stand = new THREE.AnimationMixer(rider);
      stand.clipAction(idle).play();
      stand.update(0);
    }
    rider.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rider);
    const scale = 1.72 / Math.max(box.getSize(new THREE.Vector3()).y, 0.001);
    rider.scale.setScalar(scale);
    rider.rotation.y = Math.PI;
    const hips = seatRider(rider);
    rider.position.set(
      0,
      0.92 - (hips ? hips.y * scale : 0.5),
      0.3 + (hips ? hips.z * scale : 0),
    );
    body.add(rider);
    castShadows(group, tier === "high");
    if (tier === "low") group.add(blobShadow(2, 0.7));
    return { group, body, wheels, lamp };
  }, [gltf, tier, bike]);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef<{ x: number; z: number } | null>(null);
  React.useEffect(
    () => (WATCHING ? watchBody(made.group, "boda", "boda") : undefined),
    [made],
  );

  useFrame(() => {
    const p = poseAt(track, pose, clock.now(), scratch.current, metre);
    made.group.visible = p.opacity > 0.5;
    made.group.position.set(p.x, 0, p.z);
    made.group.rotation.y = yawOf(p.heading);
    made.body.rotation.x = clamp(p.pitch, -0.05, 0.05);
    // A rider leans into the bend (the physics' roll for a boda).
    made.body.rotation.z = clamp(-p.roll, -0.45, 0.45);
    const was = last.current;
    if (was) {
      const fwd =
        (p.x - was.x) * Math.cos(p.heading) +
        (p.z - was.z) * Math.sin(p.heading);
      for (const wheel of made.wheels)
        wheel.rotation.x -= clamp(fwd / 0.36, -0.6, 0.6);
    }
    last.current = { x: p.x, z: p.z };
    made.lamp.emissiveIntensity = p.braking ? 2.6 : 0.4;
  });
  return <primitive object={made.group} />;
}

/** A football: rolls along its track. */
export function Ball({ track, clock }: { track: Track; clock: Clock }) {
  const mesh = React.useRef<THREE.Mesh>(null);
  const scratch = React.useRef(emptyPose());
  const metre = React.useContext(SceneMetre);
  const last = React.useRef<{ x: number; z: number } | null>(null);
  useFrame(() => {
    const p = poseAt(track, undefined, clock.now(), scratch.current, metre);
    const m = mesh.current;
    if (!m) return;
    m.position.set(p.x, 0.11, p.z);
    const was = last.current;
    if (was) {
      const dx = p.x - was.x;
      const dz = p.z - was.z;
      m.rotation.z -= dx / 0.11;
      m.rotation.x += dz / 0.11;
    }
    last.current = { x: p.x, z: p.z };
  });
  return (
    <mesh ref={mesh} castShadow>
      <icosahedronGeometry args={[0.11, 2]} />
      <meshStandardMaterial color="#f2f2ee" roughness={0.5} flatShading />
    </mesh>
  );
}
