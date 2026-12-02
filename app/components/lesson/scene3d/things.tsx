/**
 * What stands on a 3D stage (`stage-3d.tsx`), each made from what the
 * drawing put on the stage's list (`custom/uprights.ts`), and each following
 * its element in the drawing every frame:
 *
 *  - a vehicle is the Model Town Board's own car (`carFromGltf`, as the
 *    board draws it): its wheels roll by the distance it travels, the front
 *    pair steers by how fast it turns for its speed, its nose dips as it
 *    brakes and it leans in a corner, and its tail lamps light when it
 *    slows hard. Its heading is the track's (the physics'), so a skid
 *    shows as one;
 *  - a person is Kenney's model playing its own walk while it moves, its
 *    stand while it waits;
 *  - trees, houses, lamps: Kenney's models, recoloured as the 2.5D pictures
 *    are (leaves green, roofs mabati red);
 *  - a boda boda is built here (no free model exists), with a rider;
 *  - a sign is a post and its face; a kerb or pavement is a raised block;
 *  - anything else drawn standing up is itself, standing at its spot.
 */
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { carFromGltf } from "~/components/board/car-glb";
import { type CarModel, WHEEL_RADIUS } from "~/components/board/car-model";
import { GROUND } from "~/components/lesson/custom/ground.gen";
import type { Upright } from "~/components/lesson/custom/uprights";
import { headingAt, type Track } from "~/components/lesson/custom/use-tracks";
import { BOARD_CARS } from "~/lib/board/cars";
import type { BoardTier } from "~/lib/board/quality";
import { SturdyGLTFLoader } from "~/lib/sturdy-loaders";

import { flatMatrix, inlinePaint } from "./ground";
import { MODELS } from "./models.gen";
import { seatRider } from "./rider-pose";

/** Scene units in a metre (a 3.94 m saloon is 39 units). */
const METRE = 9.9;
const DEG = Math.PI / 180;
/**
 * People stand 1.4 times life size (2.4 m, 24 units, beside a 4 m car), so
 * they read on a phone's screen (owner, 2026-12-02). The boda's rider stays
 * life size, to sit on his bike.
 */
const PERSON_SCALE = (17 * 1.4) / 24;

type Recolor = {
  from: number;
  to: number;
  hue: number;
  sat: number;
  light: number;
};

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

/** The shortest turn from one angle to another (radians). */
const turnBetween = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * One download per picture: Kenney's models all point at the same
 * `colormap.png`, and each glTF would fetch it again. three's own cache is
 * turned on for the glTF pictures only (models are kept by `useLoader`
 * already, and other pictures are let go when their texture is).
 *
 * While a bitmap is still on its way, three keeps its fetch in the cache,
 * and a second model asking for it then waits on that fetch, which ends
 * with nothing: that model's picture is empty and it draws black. So the
 * cache holds a stand-in while the fetch runs, kept when the bitmap lands.
 */
function sharePictures() {
  const cache = THREE.Cache as typeof THREE.Cache & { shared?: boolean };
  if (cache.shared) return;
  const add = cache.add.bind(cache);
  const remove = cache.remove.bind(cache);
  const waiting = new Map<string, (file: unknown) => void>();
  cache.add = (key: string, file: unknown) => {
    // Chrome and Firefox read glTF pictures as bitmaps; Safari before 17
    // as images (only the models' own are kept).
    const kept =
      key.startsWith("image-bitmap:") ||
      (key.startsWith("image:") && key.includes("/assets/lesson/models/"));
    if (!kept) return;
    if (file instanceof Promise) {
      add(key, new Promise((resolve) => waiting.set(key, resolve)));
      return;
    }
    waiting.get(key)?.(file);
    waiting.delete(key);
    add(key, file);
  };
  // A fetch that failed: whoever waits on it gets nothing, as before.
  cache.remove = (key: string) => {
    waiting.get(key)?.(undefined);
    waiting.delete(key);
    remove(key);
  };
  cache.shared = true;
  cache.enabled = true;
}
sharePictures();

function useGltf(src: string) {
  return useLoader(SturdyGLTFLoader, src, (loader) => {
    (loader as SturdyGLTFLoader).setMeshoptDecoder(MeshoptDecoder);
  });
}

/** Where an element is on the flat now. */
function placeOf(el: SVGGraphicsElement, ground: SVGGElement) {
  const m = flatMatrix(el, ground);
  return m ? { x: m.e, y: m.f } : null;
}

/** How far into its track the element's own animation is, in seconds. */
function trackTime(el: Element, ground: Element): number | null {
  let node: Element | null = el.parentElement;
  while (node && node !== ground) {
    const animations = (node as SVGElement).getAnimations?.() ?? [];
    for (const animation of animations) {
      const effect = animation.effect as KeyframeEffect | null;
      const first = effect?.getKeyframes?.()[0];
      if (!effect || !first || !("transform" in first)) continue;
      const timing = effect.getComputedTiming();
      const duration = Number(timing.duration) || 0;
      return ((timing.progress ?? 1) * duration) / 1000;
    }
    node = node.parentElement;
  }
  return null;
}

function shadows(root: THREE.Object3D, on: boolean) {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = on;
    mesh.receiveShadow = on;
  });
}

// ---- recolouring Kenney's mint into leaves and mabati --------------------------

function shift(r: number, g: number, b: number, rule: Recolor) {
  const color = new THREE.Color(r, g, b);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  const hue = hsl.h * 360;
  if (hsl.s < 0.08 || hue < rule.from || hue > rule.to) return null;
  color.setHSL(
    rule.hue / 360,
    Math.min(1, hsl.s * rule.sat),
    Math.min(1, hsl.l * rule.light),
  );
  return color;
}

const recoloured = new Map<string, THREE.Texture>();

function recolourTexture(texture: THREE.Texture, rule: Recolor) {
  const image = texture.image as HTMLImageElement | ImageBitmap | undefined;
  if (!image) return texture;
  const key = `${(image as HTMLImageElement).src ?? texture.uuid}:${rule.hue}`;
  const found = recoloured.get(key);
  if (found) return found;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return texture;
  ctx.drawImage(image as CanvasImageSource, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const c = shift(px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255, rule);
    if (!c) continue;
    px[i] = Math.round(c.r * 255);
    px[i + 1] = Math.round(c.g * 255);
    px[i + 2] = Math.round(c.b * 255);
  }
  ctx.putImageData(data, 0, 0);
  const out = new THREE.CanvasTexture(canvas);
  out.colorSpace = texture.colorSpace;
  out.flipY = texture.flipY;
  out.magFilter = texture.magFilter;
  out.minFilter = texture.minFilter;
  recoloured.set(key, out);
  return out;
}

function recolour(root: THREE.Object3D, rule: Recolor | undefined) {
  if (!rule) return;
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = list.map((m) => {
      const material = (m as THREE.MeshStandardMaterial).clone();
      if (material.map) {
        material.map = recolourTexture(material.map, rule);
      } else if (material.color) {
        const c = material.color;
        const shifted = shift(c.r, c.g, c.b, rule);
        if (shifted) material.color.copy(shifted);
      }
      return material;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0]!;
  });
}

// ---- the board's cars ------------------------------------------------------------

/** The front wheels turn less than a real lock, so they stay in the arches (as the board). */
const MAX_STEER = 0.45;
/** The most a wheel turns in a frame, as a share of its pattern's repeat (as the board). */
const ROLL_SHARE = 0.3;

export function rollWheels(model: CarModel, metres: number) {
  const radius = model.userData.wheelRadius ?? WHEEL_RADIUS;
  const most = ((2 * Math.PI) / (model.userData.spokes ?? 10)) * ROLL_SHARE;
  for (const wheel of model.userData.wheels) {
    const own = (wheel.userData.radius as number | undefined) ?? radius;
    wheel.rotation.x -= clamp(metres / own, -most, most);
  }
}

type Motion = {
  x: number;
  y: number;
  heading: number;
  speed: number;
  accel: number;
  steer: number;
  lean: number;
  pitch: number;
  started: boolean;
};

const startMotion = (): Motion => ({
  x: 0,
  y: 0,
  heading: 0,
  speed: 0,
  accel: 0,
  steer: 0,
  lean: 0,
  pitch: 0,
  started: false,
});

/**
 * Follows an element on the flat and works out how it moves: speed (m/s,
 * forward positive), acceleration, how fast it turns. Heading is the
 * track's where it has one, else the one it was given.
 */
function follow(
  motion: Motion,
  el: SVGGraphicsElement,
  ground: SVGGElement,
  given: number,
  track: Track | undefined,
  dt: number,
) {
  const at = placeOf(el, ground);
  if (!at) return null;
  const t = track ? trackTime(el, ground) : null;
  const heading = (t !== null && track ? headingAt(track, t) : given) * DEG;
  if (!motion.started) {
    Object.assign(motion, { x: at.x, y: at.y, heading, started: true });
    return { moved: 0, turned: 0 };
  }
  const dx = at.x - motion.x;
  const dy = at.y - motion.y;
  const forward = dx * Math.cos(heading) + dy * Math.sin(heading);
  const moved = Math.hypot(dx, dy) > 60 ? 0 : forward; // a jump is not a drive
  const turned = turnBetween(motion.heading, heading);
  const step = Math.max(dt, 1 / 240);
  const speed = moved / METRE / step;
  const smooth = 1 - Math.exp(-step * 10);
  const accel = (speed - motion.speed) / step;
  motion.accel += (accel - motion.accel) * (1 - Math.exp(-step * 6));
  motion.speed += (speed - motion.speed) * smooth;
  motion.x = at.x;
  motion.y = at.y;
  motion.heading = heading;
  return { moved, turned };
}

export function Vehicle3D({
  item,
  ground,
  tier,
}: {
  item: Extract<Upright, { kind: "vehicle" }>;
  ground: SVGGElement;
  tier: BoardTier;
}) {
  const spec = MODELS[item.name as keyof typeof MODELS] as
    { car: string; paint: string } | undefined;
  const car = BOARD_CARS.find((c) => c.id === spec?.car) ?? BOARD_CARS[0];
  const gltf = useGltf(car.src);
  const holder = React.useMemo(() => {
    const group = new THREE.Group();
    const model = carFromGltf(gltf.scene, {
      paint: new THREE.Color(spec?.paint ?? "#c3c8cf").getHex(),
      simple: tier === "low",
    });
    shadows(model, tier === "high");
    const body = new THREE.Group();
    body.add(model);
    group.add(body);
    group.scale.setScalar(METRE);
    group.userData = { model, body };
    return group;
  }, [gltf, spec?.paint, tier]);
  const motion = React.useRef(startMotion());

  useFrame((_, dt) => {
    const m = motion.current;
    const step = follow(m, item.el, ground, item.heading, item.track, dt);
    if (!step) return;
    holder.visible = inSight(item.el);
    const { model, body } = holder.userData as {
      model: CarModel;
      body: THREE.Group;
    };
    holder.position.set(m.x, 0, m.y);
    // The board's cars point their nose down −z.
    holder.rotation.y = -(m.heading / DEG + 90) * DEG;
    rollWheels(model, step.moved / METRE);
    // The steering: the lock that turns this fast at this speed.
    const wheelbase = 2.6;
    const rate = step.turned / Math.max(dt, 1 / 240);
    const wanted =
      Math.abs(m.speed) > 0.4
        ? clamp(Math.atan((wheelbase * rate) / m.speed), -MAX_STEER, MAX_STEER)
        : m.steer * 0.92;
    m.steer += (wanted - m.steer) * (1 - Math.exp(-dt * 12));
    for (const hub of model.userData.steering) hub.rotation.y = -m.steer;
    // The body: its nose dips as it brakes and lifts as it pulls away;
    // it leans out of a corner.
    const pitch = clamp(m.accel * 0.0035, -0.03, 0.025);
    const lean = clamp(-m.speed * rate * 0.006, -0.035, 0.035);
    m.pitch += (pitch - m.pitch) * (1 - Math.exp(-dt * 8));
    m.lean += (lean - m.lean) * (1 - Math.exp(-dt * 8));
    body.rotation.x = m.pitch;
    body.rotation.z = m.lean;
    const braking = item.braking || (m.accel < -1.6 && m.speed > 0.3);
    model.userData.tail.emissiveIntensity = braking ? 2.6 : 0.5;
  });

  return <primitive object={holder} />;
}

// ---- Kenney's people, trees, houses and street things ----------------------------

/**
 * How high the ground is at a spot on the flat: the top of the highest
 * raised block (a pavement, an island) it is on, else 0. A person drawn on
 * a pavement stands on it, not sunk in it at road level.
 */
function groundHeightAt(
  blocks: readonly Upright[],
  ground: SVGGElement,
  x: number,
  y: number,
): number {
  let top = 0;
  for (const block of blocks) {
    if (block.kind !== "block") continue;
    const m = flatMatrix(block.el, ground);
    if (!m) continue;
    const xs = [block.x, block.x + block.w];
    const ys = [block.y, block.y + block.h];
    const px = xs.flatMap((bx) => ys.map((by) => m.a * bx + m.c * by + m.e));
    const py = xs.flatMap((bx) => ys.map((by) => m.b * bx + m.d * by + m.f));
    if (
      x >= Math.min(...px) &&
      x <= Math.max(...px) &&
      y >= Math.min(...py) &&
      y <= Math.max(...py)
    ) {
      top = Math.max(top, block.z);
    }
  }
  return top;
}

export function Model3D({
  item,
  ground,
  tier,
  blocks = [],
}: {
  item: Extract<Upright, { kind: "model" }>;
  ground: SVGGElement;
  tier: BoardTier;
  /** The stage's raised blocks, to stand on (`groundHeightAt`). */
  blocks?: readonly Upright[];
}) {
  const spec = MODELS[item.name as keyof typeof MODELS] as
    | {
        src: string;
        tall: number;
        clip?: string;
        recolor?: Recolor;
      }
    | undefined;
  if (!spec?.src) return null;
  return (
    <KitModel
      spec={spec}
      item={item}
      ground={ground}
      tier={tier}
      blocks={blocks}
    />
  );
}

function KitModel({
  spec,
  item,
  ground,
  tier,
  blocks,
}: {
  spec: { src: string; tall: number; clip?: string; recolor?: Recolor };
  item: Extract<Upright, { kind: "model" }>;
  ground: SVGGElement;
  tier: BoardTier;
  blocks: readonly Upright[];
}) {
  const gltf = useGltf(spec.src);
  const made = React.useMemo(() => {
    const model = cloneSkinned(gltf.scene);
    recolour(model, spec.recolor);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    // People stand 1.4 times life size (`PERSON_SCALE`).
    const tall = spec.clip ? spec.tall * PERSON_SCALE : spec.tall;
    const scale = (tall * (item.size ?? 1)) / Math.max(size.y, 0.001);
    const inner = new THREE.Group();
    model.position.set(-centre.x, -box.min.y, -centre.z);
    inner.add(model);
    inner.scale.setScalar(scale);
    const group = new THREE.Group();
    group.add(inner);
    shadows(group, tier === "high");
    let mixer: THREE.AnimationMixer | null = null;
    const actions: Record<string, THREE.AnimationAction> = {};
    if (gltf.animations.length) {
      mixer = new THREE.AnimationMixer(model);
      for (const name of ["walk", "idle"]) {
        const clip = gltf.animations.find((a) => a.name === name);
        if (clip) actions[name] = mixer.clipAction(clip);
      }
    }
    return { group, mixer, actions };
  }, [gltf, spec.recolor, spec.tall, item.size, tier]);
  const motion = React.useRef(startMotion());
  const playing = React.useRef<string | null>(null);
  const facing = React.useRef(item.heading * DEG);

  useFrame((_, dt) => {
    const at = placeOf(item.el, ground);
    if (!at) return;
    made.group.visible = inSight(item.el);
    const m = motion.current;
    const step = Math.max(dt, 1 / 240);
    let pace = 0;
    if (m.started) {
      const dx = at.x - m.x;
      const dy = at.y - m.y;
      const d = Math.hypot(dx, dy);
      pace = d > 40 ? 0 : d / METRE / step;
      m.speed += (pace - m.speed) * (1 - Math.exp(-step * 8));
      // A person turns to the way they walk.
      if (pace > 0.3) {
        const want = Math.atan2(dy, dx);
        facing.current +=
          turnBetween(facing.current, want) * (1 - Math.exp(-step * 10));
      }
    }
    m.x = at.x;
    m.y = at.y;
    m.started = true;
    if (m.speed < 0.15) {
      facing.current +=
        turnBetween(facing.current, item.heading * DEG) *
        (1 - Math.exp(-step * 4));
    }
    made.group.position.set(
      at.x,
      groundHeightAt(blocks, ground, at.x, at.y),
      at.y,
    );
    // Kenney's models face +z: towards you at heading 90.
    made.group.rotation.y = Math.PI / 2 - facing.current;
    if (made.mixer) {
      const want =
        m.speed > 0.25 && made.actions.walk
          ? "walk"
          : made.actions.idle
            ? "idle"
            : null;
      if (want && want !== playing.current) {
        const next = made.actions[want]!;
        const last = playing.current ? made.actions[playing.current] : null;
        next.reset().play();
        if (last) next.crossFadeFrom(last, 0.25, false);
        playing.current = want;
      }
      if (made.actions.walk) {
        made.actions.walk.timeScale = clamp(m.speed / 1.3, 0.6, 1.8);
      }
      made.mixer.update(dt);
    }
  });

  return <primitive object={made.group} />;
}

const sightHolders = new WeakMap<Element, Element | null>();

/**
 * Whether a thing is in sight: an actor the driver cannot see yet is
 * faded out on the flat (its holder has `data-sight`, `street-scene.tsx`),
 * and left out here.
 */
function inSight(el: Element): boolean {
  let holder = sightHolders.get(el);
  if (holder === undefined) {
    holder = el.closest("[data-sight]");
    sightHolders.set(el, holder);
  }
  return !holder || Number(getComputedStyle(holder).opacity) > 0.5;
}

// ---- the boda boda ---------------------------------------------------------------

export function Boda3D({
  item,
  ground,
  tier,
}: {
  item: Extract<Upright, { kind: "boda" }>;
  ground: SVGGElement;
  tier: BoardTier;
}) {
  const riderSpec = MODELS["man-stand" as keyof typeof MODELS] as {
    src: string;
  };
  const gltf = useGltf(riderSpec.src);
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
      body.add(wheel);
      wheels.push(wheel);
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
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.4), dark);
    carrier.position.set(0, 0.84, 0.78);
    const lamp = new THREE.MeshStandardMaterial({
      color: "#ff3b30",
      emissive: "#ff2a1f",
      emissiveIntensity: 0.4,
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.04), lamp);
    tail.position.set(0, 0.78, 1.0);
    body.add(tank, seat, engine, fork, bars, carrier, tail);
    // The rider: one of the scenes' people (Quaternius), stood at their
    // relaxed stand, then sat astride (`rider-pose.ts`), hips on the seat.
    const rider = cloneSkinned(gltf.scene);
    const idle = gltf.animations.find((a) => a.name === "idle");
    if (idle) {
      const stand = new THREE.AnimationMixer(rider);
      stand.clipAction(idle).play();
      stand.update(0);
    }
    rider.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rider);
    const scale = 1.72 / Math.max(box.getSize(new THREE.Vector3()).y, 0.001);
    rider.scale.setScalar(scale);
    // It faces +z; the bike's nose is −z.
    rider.rotation.y = Math.PI;
    const hips = seatRider(rider);
    const SEAT_TOP = 0.86;
    rider.position.set(
      0,
      SEAT_TOP + 0.06 - (hips ? hips.y * scale : 0.5),
      0.3 + (hips ? hips.z * scale : 0),
    );
    body.add(rider);
    group.scale.setScalar(METRE);
    shadows(group, tier === "high");
    return { group, body, wheels, lamp };
  }, [gltf, tier]);
  const motion = React.useRef(startMotion());

  useFrame((_, dt) => {
    const m = motion.current;
    const step = follow(m, item.el, ground, item.heading, undefined, dt);
    if (!step) return;
    made.group.visible = inSight(item.el);
    made.group.position.set(m.x, 0, m.y);
    made.group.rotation.y = -(m.heading / DEG + 90) * DEG;
    for (const wheel of made.wheels)
      wheel.rotation.x -= step.moved / METRE / 0.36;
    const pitch = clamp(m.accel * 0.004, -0.05, 0.04);
    m.pitch += (pitch - m.pitch) * (1 - Math.exp(-dt * 8));
    made.body.rotation.x = m.pitch;
    const braking = item.braking || (m.accel < -1.6 && m.speed > 0.3);
    made.lamp.emissiveIntensity = braking ? 2.6 : 0.4;
  });

  return <primitive object={made.group} />;
}

// ---- signs, kerbs, and any other upright drawing -----------------------------------

function signFace(kind: "stop" | "give-way") {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const c = size / 2;
    if (kind === "stop") {
      const r = size * 0.48;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.save();
      ctx.translate(c, c);
      ctx.scale(0.9, 0.9);
      ctx.translate(-c, -c);
      ctx.fillStyle = "#c8102e";
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#ffffff";
      ctx.font = `800 ${size * 0.25}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("STOP", c, c + size * 0.01);
    } else {
      ctx.beginPath();
      ctx.moveTo(size * 0.04, size * 0.12);
      ctx.lineTo(size * 0.96, size * 0.12);
      ctx.lineTo(c, size * 0.92);
      ctx.closePath();
      ctx.lineJoin = "round";
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = size * 0.09;
      ctx.strokeStyle = "#c8102e";
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function Sign3D({
  item,
  ground,
  tier,
  facing,
}: {
  item: Extract<Upright, { kind: "sign" }>;
  ground: SVGGElement;
  tier: BoardTier;
  /** Which way the camera looks from, so the face turns to it. */
  facing: number;
}) {
  const made = React.useMemo(() => {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({
      color: "#b9bec4",
      roughness: 0.4,
      metalness: 0.7,
    });
    const tall = 30;
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, tall, 10),
      steel,
    );
    post.position.y = tall / 2;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(26 * item.size, 26 * item.size),
      new THREE.MeshStandardMaterial({
        map: signFace(item.sign),
        transparent: true,
        alphaTest: 0.4,
        roughness: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    face.position.set(0, tall + 10 * item.size, 1);
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(26 * item.size, 26 * item.size),
      new THREE.MeshStandardMaterial({
        color: "#8a9097",
        transparent: true,
        alphaMap: (face.material as THREE.MeshStandardMaterial).map,
        alphaTest: 0.4,
      }),
    );
    back.position.set(0, tall + 10 * item.size, 0.6);
    back.rotation.y = Math.PI;
    group.add(post, face, back);
    shadows(group, tier === "high");
    return group;
  }, [item.sign, item.size, tier]);
  useFrame(() => {
    const at = placeOf(item.el, ground);
    if (!at) return;
    made.position.set(at.x, 0, at.y);
    made.rotation.y = facing;
  });
  return <primitive object={made} />;
}

function flatColour(fill: string, fallback: string) {
  const hex = /#[0-9a-f]{3,8}/i.exec(fill)?.[0];
  return hex ?? fallback;
}

const tiles = new Map<string, THREE.Texture>();
function tileOf(name: keyof typeof GROUND) {
  let texture = tiles.get(name);
  if (!texture) {
    texture = new THREE.TextureLoader().load(GROUND[name].src);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    tiles.set(name, texture);
  }
  return texture;
}

/** A small whole-number hash of a block's id, to keep touching blocks apart. */
function nudgeOf(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 7) * 0.025;
}

export function Block3D({
  item,
  ground,
  tier,
  wet,
}: {
  item: Extract<Upright, { kind: "block" }>;
  ground: SVGGElement;
  tier: BoardTier;
  wet: boolean;
}) {
  const mesh = React.useMemo(() => {
    const surface = /ls-(tar|grass|paving)/.exec(item.fill)?.[1] as
      keyof typeof GROUND | undefined;
    const roughness = wet ? 0.3 : 0.9;
    let top: THREE.MeshStandardMaterial;
    if (surface) {
      const map = tileOf(surface).clone();
      map.needsUpdate = true;
      map.repeat.set(
        item.w / GROUND[surface].units,
        item.h / GROUND[surface].units,
      );
      top = new THREE.MeshStandardMaterial({ map, roughness });
    } else {
      top = new THREE.MeshStandardMaterial({
        color: flatColour(item.fill, "#aeaba1"),
        roughness,
      });
    }
    const side = new THREE.MeshStandardMaterial({
      color: flatColour(item.side, "#77756d"),
      roughness: 0.85,
    });
    // Blocks that touch or overlap (a pavement's corner) stand at a hair
    // different heights, so their tops never flicker through each other.
    const height = Math.max(0.2, item.z) + nudgeOf(item.id);
    const box = new THREE.Mesh(new THREE.BoxGeometry(item.w, height, item.h), [
      side,
      side,
      top,
      side,
      side,
      side,
    ]);
    box.receiveShadow = tier === "high";
    box.castShadow = tier === "high";
    box.userData.height = height;
    return box;
  }, [item.id, item.w, item.h, item.z, item.fill, item.side, tier, wet]);
  // Placed where its drawing is on the flat: a block inside a moved group
  // (a strip drawn on a bigger slab) or a moving one (a scrolling verge)
  // goes with it.
  useFrame(() => {
    const m = flatMatrix(item.el, ground);
    if (!m) return;
    const cx = item.x + item.w / 2;
    const cy = item.y + item.h / 2;
    const height = mesh.userData.height as number;
    mesh.position.set(
      m.a * cx + m.c * cy + m.e,
      height / 2,
      m.b * cx + m.d * cy + m.f,
    );
    mesh.scale.set(Math.abs(m.a) || 1, 1, Math.abs(m.d) || 1);
  });
  return <primitive object={mesh} />;
}

/**
 * An upright drawing (in its own units, y up negative) as a picture's
 * markup, with its live paint (a lamp lit by a class or an animation).
 */
function pictureOf(inner: SVGGraphicsElement, scale: number) {
  const box = inner.getBBox();
  if (box.width < 0.5 || box.height < 0.5) return null;
  const pad = 1;
  const view = {
    x: box.x - pad,
    y: box.y - pad,
    w: box.width + pad * 2,
    h: box.height + pad * 2,
  };
  const w = Math.max(2, Math.round(view.w * scale));
  const h = Math.max(2, Math.round(view.h * scale));
  const copy = inner.cloneNode(true) as Element;
  inlinePaint(inner, copy);
  // A drawing made into a picture has no web fonts: name ones every phone has.
  const body = copy.innerHTML.replace(
    /system-ui,?\s*sans-serif|system-ui/g,
    "Helvetica, Arial, sans-serif",
  );
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${view.x} ${view.y} ${view.w} ${view.h}" font-family="Helvetica, Arial, sans-serif">${body}</svg>`;
  return { markup, view, w, h, label: Boolean(inner.querySelector("text")) };
}

/**
 * Any other upright drawing, standing as itself at its spot: a signal head
 * (its lamps as lit now), a label, a board. One with words on it (a
 * distance, a "!") is a label: drawn over the props, never hidden behind
 * a house or a lamp post.
 */
export function Billboard3D({
  item,
  ground,
}: {
  item: Extract<Upright, { kind: "billboard" }>;
  ground: SVGGElement;
}) {
  const sprite = React.useMemo(() => {
    const material = new THREE.SpriteMaterial({
      transparent: true,
      alphaTest: 0.05,
      depthWrite: true,
    });
    const s = new THREE.Sprite(material);
    s.visible = false;
    return s;
  }, []);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  // Looked at a few times a second, and drawn again when its picture
  // changes (a light turning amber, by a class, an attribute or an
  // animation).
  React.useEffect(() => {
    let last = "";
    let pending = false;
    let alive = true;
    const look = () => {
      const inner = item.el.firstElementChild as SVGGraphicsElement | null;
      if (!inner || pending) return;
      const pic = pictureOf(inner, Math.min(6, gl.getPixelRatio() * 3));
      if (!pic || pic.markup === last) return;
      last = pic.markup;
      pending = true;
      const url = URL.createObjectURL(
        new Blob([pic.markup], { type: "image/svg+xml;charset=utf-8" }),
      );
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        pending = false;
        if (!alive) return;
        const texture = new THREE.Texture(image);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        const material = sprite.material;
        material.map?.dispose();
        material.map = texture;
        material.depthTest = !pic.label;
        material.needsUpdate = true;
        sprite.renderOrder = pic.label ? 20 : 0;
        sprite.scale.set(pic.view.w, pic.view.h, 1);
        // Stand it on its spot: the drawing's 0,0 is where it touches the ground.
        sprite.center.set(
          -pic.view.x / pic.view.w,
          1 + pic.view.y / pic.view.h,
        );
        sprite.visible = true;
        invalidate();
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        pending = false;
      };
      image.src = url;
    };
    look();
    const timer = window.setInterval(look, 200);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [item.el, sprite, gl, invalidate]);

  useFrame(() => {
    const at = placeOf(item.el, ground);
    if (!at) return;
    sprite.position.set(at.x, 0, at.y);
  });

  return <primitive object={sprite} />;
}

/**
 * One of the models standing still at a spot on the flat, with nothing in
 * a drawing to follow: the course road's trees, lamps and houses.
 */
export function PlacedModel({
  name,
  x,
  y,
  heading = 90,
  size = 1,
  tier,
}: {
  name: string;
  x: number;
  y: number;
  heading?: number;
  size?: number;
  tier: BoardTier;
}) {
  const spec = MODELS[name as keyof typeof MODELS] as
    { src?: string; tall: number; recolor?: Recolor } | undefined;
  if (!spec?.src) return null;
  return (
    <PlacedKitModel
      src={spec.src}
      tall={spec.tall * size}
      recolor={spec.recolor}
      x={x}
      y={y}
      heading={heading}
      tier={tier}
    />
  );
}

function PlacedKitModel({
  src,
  tall,
  recolor: rule,
  x,
  y,
  heading,
  tier,
}: {
  src: string;
  tall: number;
  recolor?: Recolor;
  x: number;
  y: number;
  heading: number;
  tier: BoardTier;
}) {
  const gltf = useGltf(src);
  const group = React.useMemo(() => {
    const model = cloneSkinned(gltf.scene);
    recolour(model, rule);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const centre = box.getCenter(new THREE.Vector3());
    const height = Math.max(box.getSize(new THREE.Vector3()).y, 0.001);
    model.position.set(-centre.x, -box.min.y, -centre.z);
    const inner = new THREE.Group();
    inner.add(model);
    inner.scale.setScalar(tall / height);
    const outer = new THREE.Group();
    outer.add(inner);
    outer.position.set(x, 0, y);
    outer.rotation.y = Math.PI / 2 - heading * DEG;
    shadows(outer, tier === "high");
    return outer;
  }, [gltf, rule, tall, x, y, heading, tier]);
  return <primitive object={group} />;
}
