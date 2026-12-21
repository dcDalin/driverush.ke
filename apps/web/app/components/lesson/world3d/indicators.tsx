/**
 * A vehicle's indicators, as a real car's (owner, 2026-12-05: "the
 * indicators are fake … should be realistic looking"):
 *
 *  - on the bodywork, where the car's own lamps are: each model's
 *    indicators, front, rear and the side repeaters, are measured off its
 *    lamp meshes (`AIMS`) and felt once with rays (`lampSpots`); each
 *    lamp is an amber lens laid on that surface, facing out of it;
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
import type { BoardCarId } from "@workspace/board-core/cars";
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
  /** Whether its ray met the bodywork (a miss leaves it at the aim). */
  felt: boolean;
};

/** A lens's size (m: across, high) and its flare's (m), by kind. */
const LENS: Record<Kind, { w: number; h: number; flare: number }> = {
  front: { w: 0.17, h: 0.075, flare: 1.35 },
  rear: { w: 0.15, h: 0.085, flare: 1.25 },
  side: { w: 0.075, h: 0.035, flare: 0.7 },
};

/**
 * Where each model's own indicators are, measured off its lamp meshes
 * (the left side; the right mirrors it), in the model's frame:
 * `front` and `rear` are the lamp's [x out from the middle, y], felt from
 * ahead and from behind; `side` is the repeater's [y, z], felt from the
 * side. A guess from the model's box put the van's front lamps on its
 * flanks (its mirrors widen the box), the lorry's on its cab face, and
 * most cars' below the headlamp on the bumper's corner.
 */
const AIMS: Record<
  BoardCarId,
  { front: [number, number]; rear: [number, number]; side: [number, number] }
> = {
  // The headlamp's and the tail lamp's outer ends; the repeater on the mirror.
  saloon: { front: [0.62, 0.66], rear: [0.64, 0.76], side: [0.9, -0.6] },
  // In the headlamp's outer end and the tall tail lamp; on the wing.
  hatchback: { front: [0.6, 0.84], rear: [0.62, 1.0], side: [0.85, -0.87] },
  // Its amber corner lamps and the tail lamp's signal band; on the wing.
  wagon: { front: [0.72, 0.71], rear: [0.69, 0.82], side: [0.75, -1.05] },
  // The headlamp's and the tail lamp's outer ends; on the wing.
  suv: { front: [0.6, 0.77], rear: [0.6, 0.92], side: [0.8, -1.1] },
  // The headlamp's outer end, the tall tail lamp; its own amber repeater.
  crossover: { front: [0.64, 0.82], rear: [0.62, 1.0], side: [0.835, -0.9] },
  // Its amber corner lamps and the tail lamp's amber; on the wing.
  pickup: { front: [0.64, 0.78], rear: [0.645, 0.885], side: [0.85, -1.18] },
  // The amber at the headlamp's corner and in the tail lamp; the repeater
  // on the corner panel behind the headlamp (its wheel is under the door).
  van: { front: [0.85, 0.92], rear: [0.83, 0.9], side: [0.9, -1.85] },
  // The bumper's end by the headlamp, the rear cluster's amber; the
  // repeater on the cab's corner under the kerb window.
  lorry: { front: [0.72, 0.43], rear: [0.64, 0.54], side: [0.7, -2.55] },
};

const spotsOf = new WeakMap<THREE.Object3D, LampSpot[]>();

/**
 * Where a model's indicators are: each aimed at the model's own lamp
 * (`AIMS`) and felt with a ray against its bodywork (never its glass or
 * wheels), for the surface and the way it faces; once per model.
 */
export function lampSpots(model: THREE.Object3D, car: BoardCarId): LampSpot[] {
  const known = spotsOf.get(model);
  if (known) return known;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const body: THREE.Mesh[] = [];
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (node.name === "glass") return;
    let up: THREE.Object3D | null = node;
    while (up) {
      if (/^wheel_/.test(up.name)) return;
      up = up.parent;
    }
    body.push(node);
  });
  const ray = new THREE.Raycaster();
  const feel = (from: THREE.Vector3, toward: THREE.Vector3) => {
    ray.set(from, toward);
    const hit = ray.intersectObjects(body, false)[0];
    if (!hit?.face) {
      return {
        position: from,
        normal: toward.clone().negate(),
        felt: false,
      };
    }
    const normal = hit.face.normal
      .clone()
      .transformDirection(hit.object.matrixWorld);
    // A face the ray met from behind (a model's odd winding): turn it out.
    if (normal.dot(toward) > 0) normal.negate();
    return { position: hit.point, normal, felt: true };
  };
  // Felt from both faces: some models' panels are wound inside out, and a
  // one-sided ray passes straight through them.
  const sides = body.map((mesh) => {
    const material = mesh.material as THREE.Material;
    const was = material.side;
    material.side = THREE.DoubleSide;
    return { material, was };
  });
  const aim = AIMS[car];
  const spots: LampSpot[] = [];
  for (const side of ["left", "right"] as const) {
    const out = side === "left" ? -1 : 1;
    const front = feel(
      new THREE.Vector3(out * aim.front[0], aim.front[1], box.min.z - 1),
      new THREE.Vector3(0, 0, 1),
    );
    const rear = feel(
      new THREE.Vector3(out * aim.rear[0], aim.rear[1], box.max.z + 1),
      new THREE.Vector3(0, 0, -1),
    );
    const repeater = feel(
      new THREE.Vector3(out * (box.max.x + 1), aim.side[0], aim.side[1]),
      new THREE.Vector3(-out, 0, 0),
    );
    spots.push(
      { side, kind: "front", ...front },
      { side, kind: "rear", ...rear },
      { side, kind: "side", ...repeater },
    );
  }
  for (const { material, was } of sides) material.side = was;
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
  // Flashing while the scene stands still (a question): ask for frames, but
  // only while a lamp is lit and the canvas is on screen. A scene that runs
  // draws anyway; one that stands still with no lamp lit needs nothing.
  const flashing = React.useRef(false);
  const domElement = useThree((s) => s.gl.domElement);
  React.useEffect(() => {
    if (!signals.length) return;
    let seen = true;
    const watch =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            seen = entry?.isIntersecting ?? true;
            if (seen) invalidate();
          });
    watch?.observe(domElement);
    const id = window.setInterval(() => {
      if (flashing.current && seen && !document.hidden) invalidate();
    }, 40);
    return () => {
      window.clearInterval(id);
      watch?.disconnect();
    };
  }, [signals, invalidate, domElement]);
  const normal = React.useMemo(() => new THREE.Vector3(), []);
  const toCamera = React.useMemo(() => new THREE.Vector3(), []);
  const at = React.useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock: wall }) => {
    const t = now();
    const s = state.current;
    const lock = steer();
    const level: Record<"left" | "right", number> = { left: 0, right: 0 };
    let anyOn = false;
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
      anyOn = true;
    }
    flashing.current = anyOn;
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
