/**
 * A vehicle's indicators, as a real car's (owner, 2026-12-05: "the
 * indicators are fake … should be realistic looking"):
 *
 *  - on the bodywork, where the car's own lamps are: each model is felt
 *    once with rays (`lampSpots`) for its front corners at headlamp
 *    height, its tail lamps' outer edges and a repeater on each front
 *    wing behind the wheel; each lamp is an amber lens laid on that
 *    surface, facing out of it;
 *  - lit, the lens glows and throws a soft flare round it, seen only from
 *    the side the lamp faces (a front lamp is not seen from behind);
 *  - a flasher's beat: 85 flashes a minute, a bulb warming up and cooling
 *    off, the first flash the moment it is switched on, still flashing
 *    while a scene is held for a question;
 *  - it cancels itself once the car has turned the way it signalled and
 *    the wheels come back straight, as a steering column does.
 *
 * The lamps sit inside the sprung body, so they ride its dive and lean.
 * Every frame only moves refs and numbers (`docs/3d.md`, rule 4).
 */
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { canvasTexture } from "./canvas-texture";

/** A vehicle's indicators on one side, blinking from `from` to `to` (s). */
export type Indicator = { side: "left" | "right"; from: number; to: number };

/** The flasher: one flash every PERIOD seconds, lit for ON of it (85 a minute). */
export const PERIOD = 60 / 85;
const ON = 0.38;
/** A bulb's filament warming and cooling (s). */
const WARM = 0.035;
const COOL = 0.07;

/** How bright a lamp is `s` seconds after the indicator was switched on (0 to 1). */
export function flasher(s: number): number {
  if (s < 0) return 0;
  const p = s % PERIOD;
  if (p < ON) return 1 - Math.exp(-p / WARM);
  const lit = 1 - Math.exp(-ON / WARM);
  return lit * Math.exp(-(p - ON) / COOL);
}

/**
 * The steering past which a turn counts, and back under which it is over
 * (radians): the column's cam that knocks the stalk off.
 */
const TURNED = 0.22;
const STRAIGHT = 0.05;

type Kind = "front" | "rear" | "side";

/** One lamp on a model, in the model's own frame (nose down −z, left −x). */
export type LampSpot = {
  side: "left" | "right";
  kind: Kind;
  position: THREE.Vector3;
  /** Out of the bodywork there. */
  normal: THREE.Vector3;
};

/** A lens's size (m: across, high) and its flare's (m), by kind. */
const LENS: Record<Kind, { w: number; h: number; flare: number }> = {
  front: { w: 0.17, h: 0.075, flare: 1.35 },
  rear: { w: 0.15, h: 0.085, flare: 1.25 },
  side: { w: 0.075, h: 0.035, flare: 0.7 },
};

const spotsOf = new WeakMap<THREE.Object3D, LampSpot[]>();

/**
 * Where a model's indicators are: felt with rays against its bodywork
 * (never its glass or wheels), once per model. A ray that finds nothing
 * leaves the lamp at the corner of the model's box.
 */
export function lampSpots(model: THREE.Object3D): LampSpot[] {
  const known = spotsOf.get(model);
  if (known) return known;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const body: THREE.Mesh[] = [];
  const tails: THREE.Box3[] = [];
  const wheels: THREE.Vector3[] = [];
  let wheelRadius = size.y * 0.2;
  model.traverse((node) => {
    if (/^wheel_f[lr]$/.test(node.name)) {
      wheels.push(node.getWorldPosition(new THREE.Vector3()));
      const r: unknown = node.userData.radius;
      if (typeof r === "number") wheelRadius = r;
    }
    if (!(node instanceof THREE.Mesh)) return;
    if (node.name === "glass") return;
    let up: THREE.Object3D | null = node;
    while (up) {
      if (/^wheel_/.test(up.name)) return;
      up = up.parent;
    }
    if (node.name === "tail") {
      tails.push(new THREE.Box3().setFromObject(node));
    }
    body.push(node);
  });
  const ray = new THREE.Raycaster();
  const feel = (
    from: THREE.Vector3,
    toward: THREE.Vector3,
    fallback: THREE.Vector3,
  ): { position: THREE.Vector3; normal: THREE.Vector3 } => {
    ray.set(from, toward);
    const hit = ray.intersectObjects(body, false)[0];
    if (!hit?.face) {
      return { position: fallback, normal: toward.clone().negate() };
    }
    const normal = hit.face.normal
      .clone()
      .transformDirection(hit.object.matrixWorld);
    // A face the ray met from behind (a model's odd winding): turn it out.
    if (normal.dot(toward) > 0) normal.negate();
    return { position: hit.point, normal };
  };
  const tailBox = tails[0] ?? null;
  const rearY = tailBox
    ? (tailBox.min.y + tailBox.max.y) / 2
    : box.min.y + size.y * 0.5;
  const frontY = box.min.y + size.y * 0.42;
  const frontWheelZ = wheels.length
    ? wheels.reduce((sum, w) => sum + w.z, 0) / wheels.length
    : box.min.z + size.z * 0.18;
  const spots: LampSpot[] = [];
  for (const side of ["left", "right"] as const) {
    const out = side === "left" ? -1 : 1;
    const half = size.x / 2;
    const midX = (box.min.x + box.max.x) / 2;
    // Front: the outer end of the headlamp line, felt from ahead.
    const fx = midX + out * half * 0.8;
    const front = feel(
      new THREE.Vector3(fx, frontY, box.min.z - 1),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(fx, frontY, box.min.z),
    );
    // Rear: the tail lamp's outer edge, felt from behind.
    const tx = tailBox
      ? midX +
        out *
          Math.max(
            Math.abs(tailBox.max.x - midX),
            Math.abs(tailBox.min.x - midX),
          ) *
          0.86
      : midX + out * half * 0.8;
    const rear = feel(
      new THREE.Vector3(tx, rearY, box.max.z + 1),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(tx, rearY, box.max.z),
    );
    // A repeater on the wing, just behind the front wheel's arch.
    const sz = frontWheelZ + wheelRadius * 1.45;
    const sy = box.min.y + wheelRadius * 2.05;
    const repeater = feel(
      new THREE.Vector3(midX + out * (half + 1), sy, sz),
      new THREE.Vector3(-out, 0, 0),
      new THREE.Vector3(midX + out * half, sy, sz),
    );
    spots.push(
      { side, kind: "front", ...front },
      { side, kind: "rear", ...rear },
      { side, kind: "side", ...repeater },
    );
  }
  spotsOf.set(model, spots);
  return spots;
}

// ---- shared by every lamp ------------------------------------------------------

const AMBER = "#ffa31a";
let shared: {
  lens: THREE.CircleGeometry;
  flare: THREE.Texture;
} | null = null;
function sharedParts() {
  if (shared) return shared;
  const flare = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,236,190,1)");
    g.addColorStop(0.18, "rgba(255,170,40,0.85)");
    g.addColorStop(0.45, "rgba(255,130,0,0.28)");
    g.addColorStop(1, "rgba(255,110,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  flare.colorSpace = THREE.SRGBColorSpace;
  shared = { lens: new THREE.CircleGeometry(0.5, 20), flare };
  return shared;
}

const FORWARD = new THREE.Vector3(0, 0, 1);

/** The lamps of one vehicle, each a lens on the bodywork and its flare. */
export function Indicators({
  spots,
  signals,
  now,
  steer,
}: {
  spots: readonly LampSpot[];
  signals: readonly Indicator[];
  /** The scene's moment (s). */
  now: () => number;
  /** The front wheels' lock now (radians, positive right). */
  steer: () => number;
}) {
  const parts = sharedParts();
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  // Each lamp's own materials: its brightness is its own.
  // Each lamp's own materials (its brightness is its own), declared as
  // JSX so React Three Fiber frees them when the lamp goes: freed by hand
  // in an effect, React's second run in development freed them while the
  // scene's shaders were still compiling, and the scene never came up.
  const lamps = React.useMemo(
    () =>
      spots.map((spot) => ({
        spot,
        turn: new THREE.Quaternion().setFromUnitVectors(
          FORWARD,
          spot.normal.clone().normalize(),
        ),
        lens: null as THREE.MeshBasicMaterial | null,
        flare: null as THREE.SpriteMaterial | null,
      })),
    [spots],
  );
  const groups = React.useRef<(THREE.Group | null)[]>([]);
  const state = React.useRef({
    since: { left: null as number | null, right: null as number | null },
    turned: { left: false, right: false },
    cancelled: { left: -1, right: -1 },
  });
  // Flashing while the scene stands still (a question): ask for frames.
  React.useEffect(() => {
    if (!signals.length) return;
    const id = window.setInterval(invalidate, 40);
    return () => window.clearInterval(id);
  }, [signals, invalidate]);
  const normal = React.useMemo(() => new THREE.Vector3(), []);
  const toCamera = React.useMemo(() => new THREE.Vector3(), []);
  const at = React.useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock: wall }) => {
    const t = now();
    const s = state.current;
    const lock = steer();
    const level: Record<"left" | "right", number> = { left: 0, right: 0 };
    for (const side of ["left", "right"] as const) {
      const signal = signals.find(
        (one) => one.side === side && t >= one.from && t <= one.to,
      );
      // Self-cancelling: turned the way it signalled, then straight again.
      const way = side === "right" ? lock : -lock;
      if (signal && s.cancelled[side] !== signal.from) {
        if (way > TURNED) s.turned[side] = true;
        else if (s.turned[side] && Math.abs(lock) < STRAIGHT) {
          s.cancelled[side] = signal.from;
        }
      }
      const on = signal !== undefined && s.cancelled[side] !== signal.from;
      if (!on) {
        s.since[side] = null;
        if (!signal) s.turned[side] = false;
        continue;
      }
      s.since[side] ??= wall.elapsedTime;
      level[side] = flasher(wall.elapsedTime - s.since[side]);
    }
    lamps.forEach((lamp, i) => {
      const group = groups.current[i];
      if (!group) return;
      const lit = level[lamp.spot.side];
      group.visible = lit > 0.01;
      if (!group.visible) return;
      // Seen only from the side the lamp faces.
      group.getWorldPosition(at);
      normal.copy(FORWARD).transformDirection(group.matrixWorld);
      toCamera.copy(camera.position).sub(at).normalize();
      const facing = Math.min(
        1,
        Math.max(0, normal.dot(toCamera) * 2.2 + 0.15),
      );
      if (lamp.lens) {
        lamp.lens.opacity = Math.min(1, 0.25 + lit);
        lamp.lens.color.set(AMBER).multiplyScalar(0.6 + lit * 1.6);
      }
      if (lamp.flare) lamp.flare.opacity = lit * facing;
    });
  });

  return (
    <>
      {lamps.map((lamp, i) => {
        const size = LENS[lamp.spot.kind];
        return (
          <group
            key={`${lamp.spot.side}-${lamp.spot.kind}`}
            ref={(g) => {
              groups.current[i] = g;
            }}
            position={lamp.spot.position}
            quaternion={lamp.turn}
            visible={false}
          >
            <mesh
              geometry={parts.lens}
              position-z={0.008}
              scale={[size.w, size.h, 1]}
              renderOrder={2}
            >
              <meshBasicMaterial
                ref={(m) => {
                  lamp.lens = m;
                }}
                color={AMBER}
                toneMapped={false}
                transparent
                opacity={0}
                polygonOffset
                polygonOffsetFactor={-4}
                polygonOffsetUnits={-4}
              />
            </mesh>
            <sprite
              position-z={0.06}
              scale={[size.flare, size.flare, 1]}
              renderOrder={3}
            >
              <spriteMaterial
                ref={(m) => {
                  lamp.flare = m;
                }}
                map={parts.flare}
                color="#ffb347"
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
                transparent
                opacity={0}
              />
            </sprite>
          </group>
        );
      })}
    </>
  );
}
