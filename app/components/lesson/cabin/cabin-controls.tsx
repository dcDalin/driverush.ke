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
  warnBrake = false,
  onFlash,
}: {
  scene: THREE.Object3D;
  controls: Controls;
  dusk: boolean;
  /**
   * The brake warning light lit (low brake fluid or a failing part,
   * handbook p. 57), for chapter 5's lessons on the dashboard.
   */
  warnBrake?: boolean;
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
        warnBrake={warnBrake}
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
const LED_WHITE = new THREE.Color("#eef4ff");
// Pure enough that a bright lamp stays red through tone mapping, not
// salmon.
const TAIL_RED = new THREE.Color("#ff0200");

/**
 * The lamps the cabin file names by what they do (`lampRoles` in
 * scripts/build-cockpit.mjs). The lens over each headlamp and its housing
 * are dressed but never lit.
 */
const LIT_LAMPS = [
  "lamp_low",
  "lamp_high",
  "lamp_drl",
  "lamp_tail",
  "lamp_reverse",
  "lamp_indicator_left",
  "lamp_indicator_right",
  "lamp_rear_indicator_left",
  "lamp_rear_indicator_right",
  "lamp_repeater_left",
  "lamp_repeater_right",
] as const;
type LampName = (typeof LIT_LAMPS)[number];

/** How big each lamp's glow is at dusk (metres across). */
const GLOW_SIZE: Record<LampName, number> = {
  lamp_low: 0.6,
  lamp_high: 0.6,
  lamp_drl: 0.3,
  lamp_tail: 0.4,
  lamp_reverse: 0.3,
  lamp_indicator_left: 0.3,
  lamp_indicator_right: 0.3,
  lamp_rear_indicator_left: 0.3,
  lamp_rear_indicator_right: 0.3,
  lamp_repeater_left: 0.16,
  lamp_repeater_right: 0.16,
};

/**
 * How a lamp's part looks unlit, by its source material, and how much of
 * the lamp's light it takes when lit (the bulb or LED and its own lens all
 * of it, the chrome bowl round it some). The source draws every lens as
 * opaque near-black and the housings pure black, which is why its lamps
 * read as black holes.
 */
function dress(m: THREE.MeshStandardMaterial, node: string): { share: number } {
  const set = (look: Partial<THREE.MeshStandardMaterial>) =>
    Object.assign(m, look);
  if (m.name === "plastic1") {
    // The housing: dark grey plastic, seen through the clear lens.
    set({ roughness: 0.55, metalness: 0.2 });
    m.color.set("#2c3036");
    return { share: 0 };
  }
  if (m.name === "main_paint") {
    // A reflector's bowl: polished chrome, bright round a lit bulb.
    set({ roughness: 0.07, metalness: 1 });
    m.color.set("#eceff2");
    return { share: 0.35 };
  }
  if (m.name === "Material.014") {
    // The front indicator's bulb behind clear glass: amber-tinted chrome
    // unlit.
    set({ roughness: 0.15, metalness: 0.6 });
    m.color.set("#a5743f");
    return { share: 1 };
  }
  if (m.name === "Material.005") {
    // The tail lamp's lens: deep red moulded plastic, glossy on top, no
    // metal in it (the source's half-metal made it look chrome).
    set({ roughness: 0.22, metalness: 0, envMapIntensity: 0.7 });
    m.color.set("#4a0205");
    if (m instanceof THREE.MeshPhysicalMaterial) {
      m.clearcoat = 1;
      m.clearcoatRoughness = 0.03;
      m.specularIntensity = 0.5;
    }
    return { share: 1 };
  }
  if (m.name === "Material.003") {
    // The reversing lamp and the rear indicator: clear glass over chrome.
    set({ roughness: 0.05, metalness: 0.85 });
    m.color.set("#d6d8da");
    return { share: 1 };
  }
  if (/^lamp_(repeater|indicator)_/.test(node)) {
    // An indicator's lens (the mirror's, the headlamp's corner): smoked
    // clear glass, dark enough that lit it shows amber, not a pale peach.
    set({ roughness: 0.08, metalness: 0.5 });
    m.color.set("#4e4944");
    return { share: 1 };
  }
  // A small lens inside the headlamp (the projector's, the main beam's,
  // the running lights' LEDs, the indicator's): clear, catching the light.
  set({ roughness: 0.05, metalness: 0.45 });
  m.color.set("#d9dfe4");
  return { share: 1 };
}

/** The outer lens over each headlamp: clear glass, its shine kept. */
function dressLens(m: THREE.MeshStandardMaterial) {
  m.color.set("#ffffff");
  m.roughness = 0.02;
  m.metalness = 0;
  m.transparent = true;
  m.opacity = 0.16;
  m.depthWrite = false;
  m.envMapIntensity = 2.5;
}

/** Where a lamp glows. */
type Lamp = {
  /** Where its glows sit (each side's lamp for a pair), and which way each faces. */
  spots: { at: THREE.Vector3; facing: THREE.Vector3 }[];
};

/**
 * The lamps on the car's outside, dressed as a real car's (clear lenses,
 * chrome reflectors, grey housings) and lit from the controls as the
 * car's own switches light them: the side lights light the running LEDs
 * and the tail lamps; dipped beam the projectors; full beam (or a flash)
 * the main beams too; the foot brake the tail lamps bright; R the
 * reversing lamps; an indicator its side's front, rear and mirror lamps,
 * on the flasher's beat. At dusk a soft glow stands over each lit lamp,
 * fading as it turns away from the eye.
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
  // Where each lamp's glows stand: worked out once, without touching the
  // scene.
  const found = React.useMemo(() => {
    scene.updateWorldMatrix(true, true);
    const out = new Map<LampName, Lamp>();
    for (const name of LIT_LAMPS) {
      const node = scene.getObjectByName(name);
      if (!node) continue;
      const points: THREE.Vector3[] = [];
      node.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const position = o.geometry.getAttribute("position");
        for (let i = 0; i < position.count; i += 3) {
          points.push(
            new THREE.Vector3()
              .fromBufferAttribute(position, i)
              .applyMatrix4(o.matrixWorld),
          );
        }
      });
      // A pair (both sides' lamps in one node) glows at each side.
      const groups =
        name.endsWith("_left") || name.endsWith("_right")
          ? [points]
          : [points.filter((p) => p.x < 0), points.filter((p) => p.x >= 0)];
      const spots = groups
        .filter((g) => g.length > 0)
        .map((g) => {
          const at = new THREE.Box3()
            .setFromPoints(g)
            .getCenter(new THREE.Vector3());
          // Front lamps face down -z, rear ones +z, a mirror's to its side.
          const facing = name.startsWith("lamp_repeater")
            ? new THREE.Vector3(Math.sign(at.x), 0, -0.2).normalize()
            : new THREE.Vector3(0, 0, at.z < 0 ? -1 : 1);
          // Stood just proud of the outer lens.
          at.addScaledVector(
            facing,
            name.startsWith("lamp_repeater") ? 0.03 : 0.15,
          );
          return { at, facing };
        });
      out.set(name, { spots });
    }
    return out;
  }, [scene]);

  // Each lamp's own dressed materials, put on in an effect (and the
  // source's put back after), so a render run twice never leaves the car
  // wearing copies the frame loop does not light.
  const dressed = React.useRef(
    new Map<
      LampName,
      { material: THREE.MeshStandardMaterial; share: number }[]
    >(),
  );
  React.useLayoutEffect(() => {
    const undo: (() => void)[] = [];
    const own = (
      o: THREE.Mesh,
      change: (m: THREE.MeshStandardMaterial) => void,
    ) => {
      const before = o.material;
      const copies: THREE.Material[] = [];
      const list = (Array.isArray(before) ? before : [before]).map((m) => {
        if (!(m instanceof THREE.MeshStandardMaterial)) return m;
        const copy = m.clone();
        change(copy);
        copies.push(copy);
        return copy;
      });
      o.material = Array.isArray(before) ? list : list[0]!;
      undo.push(() => {
        o.material = before;
        for (const c of copies) c.dispose();
      });
    };
    for (const name of ["lamp_lens", "lamp_housing"]) {
      scene.getObjectByName(name)?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        // The clear lens draws after what it covers.
        if (name === "lamp_lens") o.renderOrder = 2;
        own(o, (m) => (name === "lamp_lens" ? dressLens(m) : dress(m, name)));
      });
    }
    const map = new Map<
      LampName,
      { material: THREE.MeshStandardMaterial; share: number }[]
    >();
    const optics = opticsTexture();
    for (const name of LIT_LAMPS) {
      const list: { material: THREE.MeshStandardMaterial; share: number }[] =
        [];
      scene.getObjectByName(name)?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const moulded = OPTICS.test(name);
        if (moulded) opticsUvs(o, undo);
        own(o, (m) => {
          const { share } = dress(m, name);
          m.emissive.setRGB(0, 0, 0);
          if (share > 0) list.push({ material: m, share });
          // A lamp's own light is not tone mapped: a lit lamp is full
          // white or a true red or amber (tone mapping greys a white one
          // and turns a bright red orange).
          if (share === 1) m.toneMapped = false;
          // The rear lenses' moulded optics: little cushions that catch
          // the light unlit and break the glow up lit.
          if (moulded) {
            m.bumpMap = optics;
            m.bumpScale = 1.2;
            m.emissiveMap = optics;
          }
        });
      });
      map.set(name, list);
    }
    dressed.current = map;
    return () => {
      for (const f of undo) f();
      optics.dispose();
      dressed.current = new Map();
    };
  }, [scene]);

  const lit = lamps(controls);
  const started = React.useRef<number | null>(null);
  const flashing = lit.left || lit.right;
  const glow = React.useMemo(() => glowSprite(), []);
  React.useEffect(() => () => glow.dispose(), [glow]);
  const sprites = React.useRef<Map<string, THREE.Sprite[]>>(new Map());
  const toEye = React.useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock, camera }) => {
    if (flashing && started.current === null)
      started.current = clock.elapsedTime;
    if (!flashing) started.current = null;
    const blink =
      started.current === null
        ? 0
        : flasher(clock.elapsedTime - started.current);
    const set = (name: LampName, colour: THREE.Color, strength: number) => {
      const lamp = found.get(name);
      if (!lamp) return;
      for (const { material, share } of dressed.current.get(name) ?? []) {
        material.emissive.copy(colour);
        material.emissiveIntensity = strength * share;
      }
      (sprites.current.get(name) ?? []).forEach((sprite, i) => {
        const spot = lamp.spots[i];
        if (!spot) return;
        // A lamp seen from behind its lens shows no glow.
        const facing = toEye
          .copy(camera.position)
          .sub(spot.at)
          .normalize()
          .dot(spot.facing);
        const fade = THREE.MathUtils.smoothstep(facing, -0.05, 0.55);
        sprite.visible = dusk && strength > 0.05 && fade > 0.01;
        sprite.material.opacity = Math.min(0.85, strength / 1.4) * fade;
      });
    };
    const side = lit.side || lit.beam !== "off";
    set("lamp_drl", LED_WHITE, side ? 1.4 : 0);
    set("lamp_low", WARM_WHITE, lit.beam !== "off" ? 1.6 : 0);
    set("lamp_high", WARM_WHITE, lit.beam === "full" ? 1.8 : 0);
    set("lamp_tail", TAIL_RED, lit.brake ? 1.1 : side ? 0.32 : 0);
    set("lamp_reverse", WARM_WHITE, lit.reversing ? 1.3 : 0);
    for (const s of ["left", "right"] as const) {
      const on = lit[s] ? blink * 1.4 : 0;
      set(`lamp_indicator_${s}`, AMBER, on);
      set(`lamp_rear_indicator_${s}`, AMBER, on);
      set(`lamp_repeater_${s}`, AMBER, on);
    }
  });

  return (
    <>
      {[...found.entries()].flatMap(([name, lamp]) =>
        lamp.spots.map(({ at }, i) => (
          <sprite
            key={`${name}-${i}`}
            ref={(sprite) => {
              if (!sprite) return;
              const list = sprites.current.get(name) ?? [];
              list[i] = sprite;
              sprites.current.set(name, list);
            }}
            position={at}
            scale={GLOW_SIZE[name]}
            visible={false}
          >
            <spriteMaterial
              map={glow}
              color={
                name === "lamp_tail"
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

/** The rear lamps, whose lenses carry moulded optics. */
const OPTICS = /^lamp_(tail|reverse|rear_indicator_(left|right))$/;

/**
 * Lays a rear lamp's lens out flat as seen from behind (its x and y, 6
 * repeats a metre) for the optics, on its own copy of the geometry (the
 * source's put back after).
 */
function opticsUvs(o: THREE.Mesh, undo: (() => void)[]) {
  const before = o.geometry;
  const own = before.clone();
  const position = own.getAttribute("position");
  const uv = new Float32Array(position.count * 2);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(o.matrix);
    uv[i * 2] = p.x * 6;
    uv[i * 2 + 1] = p.y * 6;
  }
  own.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  o.geometry = own;
  undo.push(() => {
    o.geometry = before;
    own.dispose();
  });
}

/**
 * A rear lens's moulded optics, one repeat (the cabin file lays them 6 to
 * a metre: cushions about a centimetre across), grey: bright on each
 * cushion's crown, dark in the grooves. Used as the lens's bumps and as
 * its glow, so a lit lamp shows its pattern as a real one does.
 */
function opticsTexture() {
  const size = 128;
  const cells = 16;
  const t = canvasTexture(size, size, (g) => {
    const image = g.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = ((x + 0.5) / size) * cells * Math.PI;
        const v = ((y + 0.5) / size) * cells * Math.PI;
        // Each cushion: a rounded crown, the rows offset like brickwork.
        const row = Math.floor(((y + 0.5) / size) * cells);
        const crown =
          Math.abs(Math.sin(u + (row % 2) * (Math.PI / 2))) *
          Math.abs(Math.sin(v));
        const level = Math.round(255 * (0.55 + 0.45 * Math.sqrt(crown)));
        const i = (y * size + x) * 4;
        image.data[i] = level;
        image.data[i + 1] = level;
        image.data[i + 2] = level;
        image.data[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A soft round glow, white, for a lit lamp at dusk. */
function glowSprite() {
  const t = canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.15, "rgba(255,255,255,0.6)");
    r.addColorStop(0.45, "rgba(255,255,255,0.12)");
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
  warnBrake,
  onFlash,
}: {
  scene: THREE.Object3D;
  tales: TellTales;
  warnBrake: boolean;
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
    const key = JSON.stringify(tales) + String(warnBrake);
    if (lit === lastLit.current && key === lastKey.current) return;
    if (blinking && lastLit.current !== null && lit !== lastLit.current)
      onFlash?.(lit);
    lastLit.current = lit;
    lastKey.current = key;
    drawScreen(canvas, tales, lit, warnBrake);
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
  warnBrake = false,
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
  // The brake warning light, between the arrows: a ! in a ring, in
  // brackets, red while the brakes need looking at.
  if (warnBrake) warningIcon(g, W / 2, 60, RED);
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

/** The brake warning light: a ! in a ring, in brackets. */
function warningIcon(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  colour: string,
) {
  g.strokeStyle = colour;
  g.fillStyle = colour;
  g.lineWidth = 5;
  g.beginPath();
  g.arc(x, y, 19, 0, Math.PI * 2);
  g.stroke();
  for (const dir of [-1, 1]) {
    g.beginPath();
    g.arc(
      x,
      y,
      28,
      dir < 0 ? Math.PI * 0.7 : -Math.PI * 0.3,
      dir < 0 ? Math.PI * 1.3 : Math.PI * 0.3,
    );
    g.stroke();
  }
  g.font = `800 28px "Inter Tight", system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("!", x, y + 1);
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
