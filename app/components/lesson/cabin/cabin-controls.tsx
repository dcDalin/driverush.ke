/**
 * The cabin working (chapter 5's labs): the controls' state
 * (`~/lib/lesson/cabin/controls`) shown on the car.
 *
 * - The parts move: the indicator stalk flicks up or down, is pushed for
 *   full beam and pulled to flash, its end turns for the lights; the wiper
 *   stalk steps down; the handbrake lifts; the pedals go down; the
 *   automatic's selector slides through P R N D. (A manual's lever and
 *   clutch move in `made-parts.tsx`.)
 * - The car answers: the screen between the dials shows the gear and the
 *   tell-tales (the green arrows flash at the flasher's own pace, green
 *   side and dipped lights, blue full beam, red handbrake), and at dusk
 *   the headlamps light the yard ahead, dipped beam kicking up to the left
 *   verge as Kenya's do.
 *
 * Frame: the cabin file's (metres, nose down -z, the driver on +x).
 */
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import {
  type Controls,
  lamps,
  selectorAt,
  type TellTales,
  tellTales,
} from "~/lib/lesson/cabin/controls";

import { canvasTexture } from "../world3d/canvas-texture";
import { flasher } from "../world3d/indicators";

/** How far each part turns or slides when worked (radians, metres). */
const TRAVEL = {
  indicator: 0.2,
  beamPush: 0.13,
  beamPull: -0.1,
  lightTwist: 0.55,
  wiperStep: 0.09,
  handbrake: 0.42,
  pedal: 0.28,
  selectorStep: 0.03,
};
/** The materials that glow behind the dials and switches, and by how much more with the lights on. */
const DASH_LIGHTS = new Set(["M_dashboard", "M_dashboard.001", "Material.016"]);
const DASH_GLOW = 3;
/** How quickly a part follows its target (higher is snappier). */
const SNAP = 18;

type Pose = { rotation: THREE.Euler; position: THREE.Vector3 };

export function CabinControlsView({
  scene,
  controls,
  dusk,
  onFlash,
}: {
  scene: THREE.Object3D;
  controls: Controls;
  dusk: boolean;
  /** The relay closing (true) or opening (false), for its tick and tock. */
  onFlash?: (on: boolean) => void;
}) {
  const parts = React.useMemo(() => {
    const out = new Map<string, { node: THREE.Object3D; rest: Pose }>();
    for (const name of [
      "stalk_indicator",
      "stalk_wiper",
      "handbrake",
      "pedal_brake",
      "pedal_accel",
      "selector",
    ]) {
      const node = scene.getObjectByName(name);
      if (!node) continue;
      out.set(name, {
        node,
        rest: {
          rotation: node.rotation.clone(),
          position: node.position.clone(),
        },
      });
    }
    return out;
  }, [scene]);

  const target = React.useMemo(() => {
    const c = controls;
    const lightTwist =
      c.lights === "dipped" ? 2 : c.lights === "parking" ? 1 : 0;
    const wiper = ["off", "intermittent", "slow", "fast"].indexOf(c.wipers);
    return {
      stalk_indicator: {
        z:
          c.indicator === "right"
            ? TRAVEL.indicator
            : c.indicator === "left"
              ? -TRAVEL.indicator
              : 0,
        y: c.flashing
          ? TRAVEL.beamPull
          : c.fullBeam && c.lights === "dipped"
            ? TRAVEL.beamPush
            : 0,
        x: lightTwist * TRAVEL.lightTwist,
      },
      stalk_wiper: { z: wiper * TRAVEL.wiperStep },
      handbrake: { x: c.handbrake ? TRAVEL.handbrake : 0 },
      pedal_brake: { x: c.pedals.brake ? TRAVEL.pedal : 0 },
      pedal_accel: { x: c.pedals.accelerator ? TRAVEL.pedal : 0 },
      selector: { slide: selectorAt(c.gear) * TRAVEL.selectorStep },
    } as Record<string, { x?: number; y?: number; z?: number; slide?: number }>;
  }, [controls]);

  // Back to rest when the view goes (the scene may be shown again).
  React.useEffect(
    () => () => {
      for (const { node, rest } of parts.values()) {
        node.rotation.copy(rest.rotation);
        node.position.copy(rest.position);
      }
    },
    [parts],
  );

  useFrame((_, delta) => {
    for (const [name, { node, rest }] of parts) {
      const t = target[name] ?? {};
      const e = node.rotation;
      e.x = THREE.MathUtils.damp(
        e.x,
        rest.rotation.x + (t.x ?? 0),
        SNAP,
        delta,
      );
      e.y = THREE.MathUtils.damp(
        e.y,
        rest.rotation.y + (t.y ?? 0),
        SNAP,
        delta,
      );
      e.z = THREE.MathUtils.damp(
        e.z,
        rest.rotation.z + (t.z ?? 0),
        SNAP,
        delta,
      );
      if (t.slide !== undefined) {
        node.position.z = THREE.MathUtils.damp(
          node.position.z,
          rest.position.z + t.slide,
          SNAP,
          delta,
        );
      }
    }
  });

  // The dials and switches light up with the side lights, as a car's
  // instruments do: their own glow, brighter.
  const glowing = React.useMemo(() => {
    const out: { material: THREE.MeshStandardMaterial; base: number }[] = [];
    const seen = new Set<THREE.Material>();
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (
          m instanceof THREE.MeshStandardMaterial &&
          !seen.has(m) &&
          DASH_LIGHTS.has(m.name)
        ) {
          seen.add(m);
          out.push({ material: m, base: m.emissiveIntensity });
        }
      }
    });
    return out;
  }, [scene]);
  const dashLit = controls.lights !== "off";
  React.useEffect(() => {
    for (const { material, base } of glowing)
      material.emissiveIntensity = base * (dashLit ? DASH_GLOW : 1);
    return () => {
      for (const { material, base } of glowing)
        material.emissiveIntensity = base;
    };
  }, [glowing, dashLit]);

  return (
    <>
      <ClusterScreen
        scene={scene}
        tales={tellTales(controls)}
        onFlash={onFlash}
      />
      {dusk && (
        <Beams beam={lamps(controls).beam} side={lamps(controls).side} />
      )}
      <CarLamps scene={scene} controls={controls} dusk={dusk} />
    </>
  );
}

// ---- the car's lamps, seen from outside -----------------------------------------

const AMBER = new THREE.Color("#ff8a10");
const WARM_WHITE = new THREE.Color("#fff1d6");
const TAIL_RED = new THREE.Color("#ff1408");

/** A lamp's own copies of its materials, so it lights alone. */
type Lamp = {
  materials: THREE.MeshStandardMaterial[];
  /** Where its glow sits: each lens's middle. */
  spots: THREE.Vector3[];
};

/**
 * The lamps on the car's outside (`lamp_*` in the cabin file), lit from
 * the controls: side lights and tail lights, dipped and full beam, the
 * brake lights with the foot brake, the reversing lamp in R, and the
 * indicators with their repeaters on the door mirrors, flashing on the
 * flasher's beat. At dusk a soft glow stands over each lit lamp.
 */
function CarLamps({
  scene,
  controls,
  dusk,
}: {
  scene: THREE.Object3D;
  controls: Controls;
  dusk: boolean;
}) {
  const found = React.useMemo(() => {
    scene.updateWorldMatrix(true, true);
    const out = new Map<string, Lamp>();
    for (const name of [
      "lamp_head",
      "lamp_tail",
      "lamp_reverse",
      "lamp_indicator_left",
      "lamp_indicator_right",
      "lamp_repeater_left",
      "lamp_repeater_right",
    ]) {
      const node = scene.getObjectByName(name);
      if (!node) continue;
      const materials: THREE.MeshStandardMaterial[] = [];
      node.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const own = (Array.isArray(o.material) ? o.material : [o.material]).map(
          (m) => {
            // The housings stay dark; the lenses and reflectors light.
            if (
              !(m instanceof THREE.MeshStandardMaterial) ||
              m.name === "plastic1"
            )
              return m;
            const copy = m.clone();
            copy.emissive = new THREE.Color(0, 0, 0);
            materials.push(copy);
            return copy;
          },
        );
        o.material = Array.isArray(o.material) ? own : own[0]!;
      });
      const box = new THREE.Box3().setFromObject(node);
      const mid = box.getCenter(new THREE.Vector3());
      // A pair (head, tail, reverse) glows at each end; one side's lamp
      // at its middle.
      const pair = box.max.x - box.min.x > 0.8;
      const spots = pair
        ? [-1, 1].map(
            (side) =>
              new THREE.Vector3(
                side * (box.max.x - 0.22),
                mid.y,
                mid.z < 0 ? box.min.z + 0.05 : box.max.z - 0.05,
              ),
          )
        : [mid];
      out.set(name, { materials, spots });
    }
    return out;
  }, [scene]);

  const lit = lamps(controls);
  const started = React.useRef<number | null>(null);
  const flashing = lit.left || lit.right;
  const glow = React.useMemo(() => glowSprite(), []);
  React.useEffect(() => () => glow.dispose(), [glow]);
  const sprites = React.useRef<Map<string, THREE.Sprite[]>>(new Map());

  useFrame(({ clock }) => {
    if (flashing && started.current === null)
      started.current = clock.elapsedTime;
    if (!flashing) started.current = null;
    const blink =
      started.current === null
        ? 0
        : flasher(clock.elapsedTime - started.current);
    const set = (name: string, colour: THREE.Color, strength: number) => {
      const lamp = found.get(name);
      if (!lamp) return;
      for (const m of lamp.materials) {
        m.emissive.copy(colour);
        m.emissiveIntensity = strength;
      }
      for (const sprite of sprites.current.get(name) ?? []) {
        sprite.visible = dusk && strength > 0.05;
        sprite.material.opacity = Math.min(0.75, strength / 6);
      }
    };
    set(
      "lamp_head",
      WARM_WHITE,
      lit.beam === "full" ? 6 : lit.beam === "dipped" ? 4 : lit.side ? 0.8 : 0,
    );
    set("lamp_tail", TAIL_RED, lit.brake ? 4 : lit.side ? 1.2 : 0);
    set("lamp_reverse", WARM_WHITE, lit.reversing ? 3 : 0);
    for (const side of ["left", "right"] as const) {
      const on = lit[side] ? blink * 5 : 0;
      set(`lamp_indicator_${side}`, AMBER, on);
      set(`lamp_repeater_${side}`, AMBER, on);
    }
  });

  return (
    <>
      {[...found.entries()].flatMap(([name, lamp]) =>
        lamp.spots.map((at, i) => (
          <sprite
            key={`${name}-${i}`}
            ref={(sprite) => {
              if (!sprite) return;
              const list = sprites.current.get(name) ?? [];
              list[i] = sprite;
              sprites.current.set(name, list);
            }}
            position={at}
            scale={name === "lamp_head" ? 0.45 : 0.25}
            visible={false}
          >
            <spriteMaterial
              map={glow}
              color={
                name.startsWith("lamp_tail")
                  ? TAIL_RED
                  : name.includes("indicator") || name.includes("repeater")
                    ? AMBER
                    : WARM_WHITE
              }
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </sprite>
        )),
      )}
    </>
  );
}

/** A soft round glow, white, for a lit lamp at dusk. */
function glowSprite() {
  const t = canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.2, "rgba(255,255,255,0.55)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- the screen between the dials ----------------------------------------------

/**
 * Our own screen over the source's (its picture is the source's trip
 * computer): the gear in the middle, the arrows above it, the lights' and
 * handbrake's tell-tales along its foot.
 */
function ClusterScreen({
  scene,
  tales,
  onFlash,
}: {
  scene: THREE.Object3D;
  tales: TellTales;
  onFlash?: (on: boolean) => void;
}) {
  const place = React.useMemo(() => {
    let screen: THREE.Mesh | null = null;
    scene.traverse((o) => {
      if (
        !screen &&
        o instanceof THREE.Mesh &&
        !Array.isArray(o.material) &&
        o.material.name === "smal_screen"
      )
        screen = o;
    });
    if (!screen) return null;
    const mesh: THREE.Mesh = screen;
    scene.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    return {
      // A hair toward the driver, so it sits on the glass.
      position: [mid.x, mid.y, mid.z + 0.003] as const,
      size: [Math.max(size.x, 0.04), Math.max(size.y, 0.06)] as const,
    };
  }, [scene]);

  const canvas = React.useMemo(
    () =>
      typeof document === "undefined"
        ? null
        : Object.assign(document.createElement("canvas"), {
            width: 256,
            height: 384,
          }),
    [],
  );
  const texture = React.useMemo(() => {
    if (!canvas) return null;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [canvas]);
  React.useEffect(() => () => texture?.dispose(), [texture]);

  // The arrows flash on the flasher's own clock, from when they came on.
  const since = React.useRef<{ on: boolean; at: number }>({ on: false, at: 0 });
  const lastLit = React.useRef<boolean | null>(null);
  const lastKey = React.useRef("");
  useFrame(({ clock }) => {
    if (!canvas || !texture) return;
    const blinking = tales.left || tales.right;
    if (blinking && !since.current.on)
      since.current = { on: true, at: clock.elapsedTime };
    if (!blinking) since.current = { on: false, at: 0 };
    const lit = blinking && flasher(clock.elapsedTime - since.current.at) > 0.5;
    const key = JSON.stringify(tales);
    if (lit === lastLit.current && key === lastKey.current) return;
    if (blinking && lastLit.current !== null && lit !== lastLit.current)
      onFlash?.(lit);
    lastLit.current = lit;
    lastKey.current = key;
    drawScreen(canvas, tales, lit);
    texture.needsUpdate = true;
  });

  if (!place || !texture) return null;
  return (
    <mesh position={place.position}>
      <planeGeometry args={[place.size[0], place.size[1]]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

const GREEN = "#38e07b";
const BLUE = "#3d8bff";
const RED = "#ff3b30";
const DIM = "#1d2630";

function drawScreen(
  canvas: HTMLCanvasElement,
  t: TellTales,
  arrowsLit: boolean,
) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const W = canvas.width;
  const H = canvas.height;
  g.fillStyle = "#06090d";
  g.fillRect(0, 0, W, H);
  // The arrows.
  const arrow = (x: number, dir: -1 | 1, on: boolean) => {
    g.fillStyle = on ? GREEN : DIM;
    g.beginPath();
    g.moveTo(x + dir * 34, 60);
    g.lineTo(x, 30);
    g.lineTo(x, 46);
    g.lineTo(x - dir * 26, 46);
    g.lineTo(x - dir * 26, 74);
    g.lineTo(x, 74);
    g.lineTo(x, 90);
    g.closePath();
    g.fill();
  };
  arrow(62, -1, t.left && arrowsLit);
  arrow(W - 62, 1, t.right && arrowsLit);
  // The gear.
  g.fillStyle = "#f2f4f6";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `700 150px "Inter Tight", system-ui, sans-serif`;
  g.fillText(t.gear, W / 2, H * 0.47);
  g.font = `600 22px "Inter Tight", system-ui, sans-serif`;
  g.fillStyle = "#8a96a3";
  g.fillText("GEAR", W / 2, H * 0.27);
  // The tell-tales along the foot.
  const y = H - 58;
  lampIcon(g, 44, y, t.parking ? GREEN : DIM, "side");
  lampIcon(g, 102, y, t.dipped ? GREEN : DIM, "dipped");
  lampIcon(g, 160, y, t.full ? BLUE : DIM, "full");
  brakeIcon(g, 216, y, t.brake ? RED : DIM);
}

/** A headlamp's tell-tale: the lamp's D and its rays. */
function lampIcon(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  colour: string,
  kind: "side" | "dipped" | "full",
) {
  g.strokeStyle = colour;
  g.fillStyle = colour;
  g.lineWidth = 5;
  g.lineCap = "round";
  if (kind === "side") {
    // Two lamps facing away from each other.
    for (const dir of [-1, 1]) {
      g.beginPath();
      g.arc(
        x + dir * 9,
        y,
        10,
        dir < 0 ? Math.PI / 2 : -Math.PI / 2,
        dir < 0 ? -Math.PI / 2 : Math.PI / 2,
        dir < 0,
      );
      g.stroke();
      for (const dy of [-8, 0, 8]) {
        g.beginPath();
        g.moveTo(x + dir * 22, y + dy);
        g.lineTo(x + dir * 30, y + dy);
        g.stroke();
      }
    }
    return;
  }
  g.beginPath();
  g.arc(x - 6, y, 15, -Math.PI / 2, Math.PI / 2);
  g.closePath();
  g.fill();
  for (const dy of [-11, -2, 7, 16]) {
    g.beginPath();
    g.moveTo(x - 12, y + dy - 4);
    g.lineTo(x - 28, y + dy + (kind === "dipped" ? 6 : -4));
    g.stroke();
  }
}

/** The parking brake's tell-tale: a P in a ring, in brackets. */
function brakeIcon(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  colour: string,
) {
  g.strokeStyle = colour;
  g.fillStyle = colour;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, y, 15, 0, Math.PI * 2);
  g.stroke();
  for (const dir of [-1, 1]) {
    g.beginPath();
    g.arc(
      x,
      y,
      22,
      dir < 0 ? Math.PI * 0.7 : -Math.PI * 0.3,
      dir < 0 ? Math.PI * 1.3 : Math.PI * 0.3,
    );
    g.stroke();
  }
  g.font = `700 20px "Inter Tight", system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("P", x, y + 1);
}

// ---- the headlamps on the yard ---------------------------------------------------

/** The headlamps' light on the ground ahead, at dusk. */
function Beams({
  beam,
  side,
}: {
  beam: "off" | "dipped" | "full";
  side: boolean;
}) {
  const pools = React.useMemo(
    () => ({
      dipped: poolTexture("dipped"),
      full: poolTexture("full"),
      side: poolTexture("side"),
    }),
    [],
  );
  React.useEffect(
    () => () => {
      for (const t of Object.values(pools)) t.dispose();
    },
    [pools],
  );
  const shown = beam !== "off" ? beam : side ? "side" : null;
  if (!shown) return null;
  // How far ahead each lights the ground, and how wide (metres).
  const reach = { dipped: [36, 14], full: [95, 26], side: [5, 3] } as const;
  const [length, width] = reach[shown];
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.02, -2.1 - length / 2]}
    >
      <planeGeometry args={[width, length]} />
      <meshBasicMaterial
        map={pools[shown]}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/**
 * A beam's pool of light on the ground, drawn once: brightest near the
 * car, fading with distance; dipped cut off flat on the right and kicked
 * up along the left verge, as a car for the left side of the road dips.
 * Its top is far from the car.
 */
function poolTexture(kind: "dipped" | "full" | "side") {
  const t = canvasTexture(256, 512, (g, c) => {
    const W = c.width;
    const H = c.height;
    const strength = kind === "full" ? 0.85 : kind === "dipped" ? 0.7 : 0.25;
    for (let y = 0; y < H; y++) {
      const ahead = 1 - y / H; // 0 at the car, 1 at the far end
      const fade = Math.pow(1 - ahead, kind === "full" ? 0.9 : 1.4);
      // The beam spreads with distance; dipped reaches further on the left.
      const spread = 0.25 + 0.75 * Math.min(1, ahead * 3);
      const half = (W / 2) * spread;
      const left = W / 2 - half * (kind === "dipped" ? 1.15 : 1);
      const right =
        W / 2 + half * (kind === "dipped" ? (ahead > 0.6 ? 0.45 : 0.85) : 1);
      const grad = g.createLinearGradient(left, 0, right, 0);
      const a = strength * fade;
      grad.addColorStop(0, `rgba(255,244,220,0)`);
      grad.addColorStop(0.3, `rgba(255,244,220,${a})`);
      grad.addColorStop(0.7, `rgba(255,244,220,${a})`);
      grad.addColorStop(1, `rgba(255,244,220,0)`);
      g.fillStyle = grad;
      g.fillRect(left, y, right - left, 1);
    }
    // Light has no edges: feathered all round.
    const copy = document.createElement("canvas");
    copy.width = W;
    copy.height = H;
    copy.getContext("2d")?.drawImage(c, 0, 0);
    g.clearRect(0, 0, W, H);
    g.filter = "blur(14px)";
    g.drawImage(copy, 0, 0);
    g.filter = "none";
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
