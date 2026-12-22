/**
 * `<BoardCar>`: a car on the table, made from one of the downloaded models
 * (`@workspace/board-core/cars`), in a school's paint and with its roof board when it
 * wears them, a soft shadow under it. Its nose points down -z and its wheels
 * sit on y = 0.
 *
 * The model is drawn as JSX from the loaded file (`useAnyModel`, shared by
 * every car made from it): each part is a `<mesh>` on the file's own shapes,
 * wearing the file's own materials (shared), except the bodywork, the glass
 * and the tail lamps, which are this car's. drei's `<Clone>` copies a model
 * as it is; a board car needs its paint, glass and lamps swapped and each
 * wheel put in a hub that steers round a spin that rolls, so it is walked
 * here instead (the same walk `<Clone>` does).
 *
 * Owner rules kept here:
 *  - a car is never seen plain and then painted (owner, 2026-11-22): the
 *    school's paint and roof board load inside the car's own Suspense
 *    (`useSturdyTexture`), and the car waits out of sight until they are in,
 *    at most `CAR_PATIENCE`, then shows in the school's plain body colour;
 *  - a new school's paint goes on the car already on the table: the paint's
 *    props change on the same material and the same `Object3D`, never a new
 *    car (the car is hidden by Suspense while the new paint comes, never
 *    shown in the leaving school's paint);
 *  - always the 1024 px paint on line-up cars (the caller picks the URL).
 */
import { liteModel } from "@workspace/board-core/cars";
import * as React from "react";
import * as THREE from "three";

import type { TopBoard as TopBoardSpec } from "../school";
import { useAnyModel } from "../use-any-model";
import { useSturdyTexture } from "../use-sturdy-texture";
import { CarFromCode, collect } from "./car-from-code";
import { type CarParts, WHEEL_RADIUS } from "./car-parts";
import { Edge } from "./highlight";
import { Quietly } from "./quietly";
import { blobTexture, sharedPicture } from "./shared";
import { TopBoard } from "./top-board";

/** How long a car waits out of sight for its paint on a slow connection (ms). */
export const CAR_PATIENCE = 8000;

const WHEEL = /^wheel_(f|r)(l|r)$/;
const ZERO = [0, 0, 0] as const;

// ---- what every car shares --------------------------------------------------

/**
 * A material for the lighter picture, which has no room to reflect: metal
 * with nothing to mirror is drawn black, so rims, chrome and lamp bowls are
 * made mostly plain there and take the daylight instead. One per material,
 * shared like the original.
 */
const plain = new WeakMap<THREE.Material, THREE.Material>();
function plainOf(material: THREE.Material): THREE.Material {
  if (
    !(material instanceof THREE.MeshStandardMaterial) ||
    material.metalness <= 0.3
  ) {
    return material;
  }
  let made = plain.get(material);
  if (!made) {
    const copy = material.clone();
    copy.metalness = 0.3;
    // A little darker: bare of reflections, bright metal reads as white.
    copy.color.multiplyScalar(0.8);
    copy.roughness = Math.max(material.roughness, 0.35);
    made = copy;
    plain.set(material, made);
  }
  return made;
}

type Shared = {
  /** Flat-shaded low-poly cars: one vertex-coloured body. */
  body: THREE.MeshStandardMaterial;
  /**
   * The windows: dark tinted glass that mirrors the room, and opaque (owner,
   * 2026-12-21: nobody needs to see inside the cars), so the empty cabin
   * never shows. Both faces drawn, for a model whose glass is one sheet.
   */
  glass: THREE.MeshStandardMaterial;
  /** The soft dark patch under a car. */
  shadow: THREE.MeshBasicMaterial;
};
const shared: Partial<Record<"simple" | "full", Shared>> = {};
function sharedFor(simple: boolean): Shared {
  const key = simple ? "simple" : "full";
  return (shared[key] ??= {
    body: new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.62,
      metalness: 0.05,
      envMapIntensity: 0.6,
    }),
    glass: simple
      ? new THREE.MeshStandardMaterial({
          color: 0x10161c,
          roughness: 0.12,
          metalness: 0.35,
          envMapIntensity: 1.1,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          // a smoky blue-green tint, as laminated glass has, under a glossy
          // coat that takes the room's light as a sheen across the pane
          color: 0x0e1519,
          roughness: 0.08,
          metalness: 0.1,
          clearcoat: 1,
          clearcoatRoughness: 0.03,
          reflectivity: 0.6,
          envMapIntensity: 1.5,
          side: THREE.DoubleSide,
        }),
    shadow: new THREE.MeshBasicMaterial({
      map: sharedPicture("car-blob", blobTexture),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      opacity: simple ? 1 : 0.6,
    }),
  });
}
let blobShape: THREE.PlaneGeometry | null = null;
const blob = () => (blobShape ??= new THREE.PlaneGeometry(3, 5.5));

/** The soft shadow under a car, shared by every car. */
export function CarBlob({ simple }: { simple: boolean }) {
  return (
    <mesh
      geometry={blob()}
      material={sharedFor(simple).shadow}
      rotation-x={-Math.PI / 2}
      position={[0, 0.03, 0.06]}
      dispose={null}
    />
  );
}

/** What a model's file says about it, read once per model. */
type ModelInfo = {
  /** A realistic car: its own materials, smooth shading, a `glass` node. */
  smooth: boolean;
  wheelRadius: number;
  spokes?: number;
  /** Where a school's name board stands on its roof. */
  roof?: { y: number; z: number };
  /** Its bodywork carries the wrap's layout (UVs): it can take a school's paint. */
  wraps: boolean;
  /** Turned over about its length, how far it lifts to rest on its roof. */
  flipLift: number;
  /** The model's own tail lamp, to copy for each car. */
  tail: THREE.MeshStandardMaterial | null;
  /** The bodywork's place in the model (its paint mesh to the car's frame). */
  paintToCar: THREE.Matrix4 | null;
  /** The lowest edge of the glass (the car's frame): its waist line. */
  beltY: number | null;
};
const infos = new WeakMap<THREE.Object3D, ModelInfo>();
function infoOf(source: THREE.Object3D): ModelInfo {
  const known = infos.get(source);
  if (known) return known;
  const info: ModelInfo = {
    smooth: false,
    wheelRadius: WHEEL_RADIUS,
    wraps: false,
    flipLift: 0,
    tail: null,
    paintToCar: null,
    beltY: null,
  };
  source.traverse((node) => {
    if (node.userData.smooth === true) info.smooth = true;
    const at: unknown = node.userData.roof;
    if (
      typeof at === "object" &&
      at !== null &&
      "y" in at &&
      "z" in at &&
      typeof at.y === "number" &&
      typeof at.z === "number"
    ) {
      info.roof = { y: at.y, z: at.z };
    }
    const radius: unknown = node.userData.wheelRadius;
    if (typeof radius === "number") info.wheelRadius = radius;
    const count: unknown = node.userData.spokes;
    if (typeof count === "number" && count > 0) info.spokes = count;
    if (node instanceof THREE.Mesh) {
      if (node.name === "paint" && node.geometry.getAttribute("uv")) {
        info.wraps = true;
      }
      if (
        node.name === "tail" &&
        !info.tail &&
        node.material instanceof THREE.MeshStandardMaterial
      ) {
        info.tail = node.material;
      }
    }
  });
  source.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(source);
  info.flipLift = size.max.y + size.min.y;
  const paint = source.getObjectByName("paint");
  if (paint) info.paintToCar = paint.matrixWorld.clone();
  const glass = source.getObjectByName("glass");
  if (glass) info.beltY = new THREE.Box3().setFromObject(glass).min.y;
  infos.set(source, info);
  return info;
}

// ---- one car from a model ----------------------------------------------------

/**
 * Whether a car's parts take the scene's shadows (the board's do; a lesson
 * street's cars only throw theirs). Set by `<BoardCar receiveShadow>`.
 */
const TakesShadows = React.createContext(true);

/**
 * What a car's paint reflects, when not the scene's light: on the board's
 * high tier, the classroom (`reflections.tsx`), so the cars shine with the
 * room they stand in while the table keeps the studio light it was made
 * for. Its own paint only: the glass is shared with the lesson scenes' cars.
 */
export const CarReflection = React.createContext<THREE.Texture | null>(null);

/** How a car's own materials are picked for each part of the model. */
type Dress = {
  smooth: boolean;
  simple: boolean;
  paint: THREE.MeshStandardMaterial;
  tail: THREE.MeshStandardMaterial;
  shared: Shared;
  shadows: boolean;
  /** Its parts take shadows too (the board's cars do). */
  receive: boolean;
  wheels: THREE.Object3D[];
  steering: THREE.Object3D[];
  wheelRadius: number;
};

function materialOf(mesh: THREE.Mesh, dress: Dress) {
  if (mesh.name === "paint") return dress.paint;
  if (mesh.name === "glass") return dress.shared.glass;
  if (mesh.name === "tail") return dress.tail;
  if (!dress.smooth) return dress.shared.body;
  // The model's own materials, shared with every car made from it.
  if (dress.simple && !Array.isArray(mesh.material)) {
    return plainOf(mesh.material);
  }
  return mesh.material;
}

/**
 * One node of the model, and everything under it, as JSX. Memoized: the node
 * is the model's and `dress` is kept, so a car re-rendering for its paint or
 * being turned over never walks its whole model again.
 */
const Part = React.memo(function Part({
  node,
  dress,
  atOrigin = false,
}: {
  node: THREE.Object3D;
  dress: Dress;
  /** A wheel, already placed by its hub. */
  atOrigin?: boolean;
}) {
  const wheel = WHEEL.test(node.name) && !WHEEL.test(node.parent?.name ?? "");
  const hubRef = React.useMemo(() => collect(dress.steering), [dress]);
  const spinRef = React.useMemo(() => collect(dress.wheels), [dress]);
  if (wheel && !atOrigin) {
    // Each wheel goes inside a hub that stays on the axle: the hub turns to
    // steer, the group inside it turns to roll. Its own radius
    // (scripts/build-real-cars.mjs measures each tyre): the board rolls a
    // wheel by it, so none slips against the road.
    const own: unknown = node.userData.radius;
    return (
      <group
        position={node.position.toArray()}
        ref={node.name.startsWith("wheel_f") ? hubRef : undefined}
      >
        <group
          ref={spinRef}
          userData={{
            radius: typeof own === "number" ? own : dress.wheelRadius,
          }}
        >
          <Part node={node} dress={dress} atOrigin />
        </group>
      </group>
    );
  }
  const children = node.children.map((child) => (
    <Part key={child.uuid} node={child} dress={dress} />
  ));
  // As numbers, so R3F sets its own vectors from them. A wheel inside its
  // hub stands at the hub's middle: no place of its own.
  const place = {
    name: node.name,
    position: atOrigin ? ZERO : node.position.toArray(),
    rotation: [node.rotation.x, node.rotation.y, node.rotation.z] as const,
    scale: node.scale.toArray(),
  };
  if (node instanceof THREE.Mesh) {
    const glass = node.name === "glass";
    return (
      <mesh
        {...place}
        geometry={node.geometry}
        material={materialOf(node, dress)}
        castShadow={dress.shadows && !glass}
        receiveShadow={dress.shadows && dress.receive}
        // The shapes are the model's (the loader's cache keeps them).
        dispose={null}
      >
        {outlined(node) ? <Edge /> : null}
        {children}
      </mesh>
    );
  }
  return <group {...place}>{children}</group>;
});

/**
 * Its big parts only (the body, the bumpers, the wheels): a lamp or a
 * badge outlined on its own would draw lines across the body.
 */
function outlined(mesh: THREE.Mesh): boolean {
  if (mesh.name === "glass") return false;
  const geometry = mesh.geometry;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere?.radius ?? 0;
  const scale = Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z);
  return radius * scale >= OUTLINED_FROM;
}

/** A part at least this big (its bounding sphere, metres) is outlined. */
const OUTLINED_FROM = 0.3;

type CarLook = {
  /** The body colour with no school paint (or while it is missing). */
  base: string;
  /** A school's paint picture, laid out for the model's wrap. */
  wrap: THREE.Texture | null;
  /** A school's (or a paid ad's) name board on the roof. */
  roof: { spec: TopBoardSpec; art: THREE.Texture } | null;
};

/**
 * A band painted all round the bodywork at the waist, just under the
 * windows, as every Kenyan matatu (a PSV) carries its yellow one (owner,
 * 2026-12-05). The lesson scenes set it for their matatus; the board never
 * does. Its colour, or null for none.
 */
export const CarBand = React.createContext<string | null>(null);

/** The band: 150 mm wide, its middle this far under the glass (m). */
const BAND_HALF = 0.075;
const BAND_DROP = 0.13;

/**
 * Paints the band on a body's material in the car's own frame (so it goes
 * all round whatever the model's picture layout, and rides with the body).
 */
function paintBand(
  material: THREE.MeshStandardMaterial,
  colour: string,
  paintToCar: THREE.Matrix4,
  beltY: number,
) {
  const uniforms = {
    uPaintToCar: { value: paintToCar },
    uBand: { value: new THREE.Color(colour) },
    uBandY: { value: beltY - BAND_DROP },
    uBandHalf: { value: BAND_HALF },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform mat4 uPaintToCar;\nvarying float vCarY;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvCarY = (uPaintToCar * vec4(transformed, 1.0)).y;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec3 uBand;\nuniform float uBandY;\nuniform float uBandHalf;\nvarying float vCarY;",
      )
      .replace(
        "#include <map_fragment>",
        [
          "#include <map_fragment>",
          "float bandEdge = fwidth(vCarY);",
          "float inBand = 1.0 - smoothstep(uBandHalf - bandEdge, uBandHalf + bandEdge, abs(vCarY - uBandY));",
          "diffuseColor.rgb = mix(diffuseColor.rgb, uBand, inBand);",
        ].join("\n"),
      );
  };
  material.customProgramCacheKey = () => "car-band";
  material.needsUpdate = true;
}

/** A car made from a loaded model, in the look it is given. */
function ModelCar({
  source,
  look,
  simple,
  flipped,
  parts,
}: {
  source: THREE.Object3D;
  look: CarLook;
  simple: boolean;
  flipped: boolean;
  parts?: React.RefObject<CarParts | null>;
}) {
  const info = infoOf(source);
  const band = React.useContext(CarBand);
  // The car's own: its bodywork and its tail lamps. Its paint changes on
  // this same material, never a new one.
  const own = React.useMemo(() => {
    const paint = simple
      ? new THREE.MeshStandardMaterial({
          flatShading: !info.smooth,
          roughness: 0.45,
        })
      : new THREE.MeshPhysicalMaterial({
          flatShading: !info.smooth,
          roughness: info.smooth ? 0.32 : 0.38,
          metalness: 0.1,
          clearcoat: info.smooth ? 0.9 : 0.7,
          clearcoatRoughness: info.smooth ? 0.1 : 0.18,
          envMapIntensity: 0.7,
        });
    // The model's own lamp, made able to glow for this car alone.
    const tail =
      info.smooth && info.tail
        ? info.tail.clone()
        : new THREE.MeshStandardMaterial({
            color: 0xa30f12,
            flatShading: true,
            roughness: 0.3,
          });
    tail.emissive.set(0x900000);
    tail.emissiveIntensity = 0.5;
    if (band && info.paintToCar && info.beltY !== null) {
      paintBand(paint, band, info.paintToCar, info.beltY);
    }
    return { paint, tail };
  }, [simple, info, band]);
  React.useEffect(
    () => () => {
      // Its own materials only: a school's paint is shared, and outlives it.
      own.paint.map = null;
      own.paint.envMap = null;
      own.paint.dispose();
      own.tail.dispose();
    },
    [own],
  );
  // A model without the wrap's layout would show one stretched pixel of the
  // picture: plain paint.
  const wrap = info.wraps ? look.wrap : null;
  React.useLayoutEffect(() => {
    own.paint.map = wrap;
    own.paint.color.set(wrap ? "#ffffff" : look.base);
    own.paint.needsUpdate = true;
  }, [own, wrap, look.base]);

  const reflected = React.useContext(CarReflection);
  React.useLayoutEffect(() => {
    own.paint.envMap = reflected;
    own.paint.needsUpdate = true;
  }, [own, reflected]);

  const receive = React.useContext(TakesShadows);
  const dress = React.useMemo<Dress>(
    () => ({
      receive,
      smooth: info.smooth,
      simple,
      paint: own.paint,
      tail: own.tail,
      shared: sharedFor(simple),
      shadows: !simple,
      wheels: [],
      steering: [],
      wheelRadius: info.wheelRadius,
    }),
    [info, simple, own, receive],
  );
  React.useEffect(() => {
    if (!parts) return;
    const mine: CarParts = {
      wheels: dress.wheels,
      steering: dress.steering,
      tail: dress.tail,
      wheelRadius: info.wheelRadius,
      spokes: info.spokes,
    };
    parts.current = mine;
    return () => {
      if (parts.current === mine) parts.current = null;
    };
  }, [parts, dress, info]);

  return (
    // Turned over about its length, then lifted so the roof rests on the
    // road, when the instructor has turned it over to close a way.
    <group
      rotation-z={flipped ? Math.PI : 0}
      position-y={flipped ? info.flipLift : 0}
    >
      <Part node={source} dress={dress} />
      {look.roof && info.roof && (
        <TopBoard
          spec={look.roof.spec}
          art={look.roof.art}
          simple={simple}
          at={info.roof}
        />
      )}
    </group>
  );
}

/** A car in its model, loaded (suspends until it is). */
function LoadedCar({
  src,
  look,
  simple,
  flipped,
  parts,
  blob = true,
}: {
  src: string;
  look: CarLook;
  simple: boolean;
  flipped: boolean;
  parts?: React.RefObject<CarParts | null>;
  blob?: boolean;
}) {
  const model = useAnyModel(src);
  return (
    <>
      <ModelCar
        source={model.scene}
        look={look}
        simple={simple}
        flipped={flipped}
        parts={parts}
      />
      {blob && <CarBlob simple={simple} />}
    </>
  );
}

/** A school's (or an ad's) roof board: what it looks like, and its picture. */
export type RoofArt = { spec: TopBoardSpec; src: string };

/**
 * The car with its paint and roof board, once both are in (suspends until
 * they are). A school's wrap is laid out as glTF expects: not flipped.
 */
function PaintedCar({
  src,
  base,
  wrapUrl,
  roof,
  anisotropy,
  simple,
  flipped,
  parts,
  blob,
  onShown,
}: {
  src: string;
  base: string;
  wrapUrl: string | null;
  roof: RoofArt | null;
  anisotropy: number;
  simple: boolean;
  flipped: boolean;
  parts?: React.RefObject<CarParts | null>;
  blob: boolean;
  onShown?: () => void;
}) {
  const [wrap = null] = useSturdyTexture(wrapUrl ? [wrapUrl] : [], {
    anisotropy,
  });
  const [art = null] = useSturdyTexture(roof ? [roof.src] : [], {
    anisotropy,
  });
  // Laid out as glTF expects (not flipped), before it is first drawn: the
  // cache holds wraps only, so every car wearing it wants it so.
  if (wrap && wrap.flipY) {
    wrap.flipY = false;
    wrap.needsUpdate = true;
  }
  const spec = roof?.spec ?? null;
  const look = React.useMemo<CarLook>(
    () => ({
      base,
      wrap,
      roof: spec && art ? { spec, art } : null,
    }),
    [base, wrap, spec, art],
  );
  const shown = React.useRef(onShown);
  shown.current = onShown;
  // Every time a look is on the table: the first, and each new school's.
  React.useEffect(() => shown.current?.(), [look]);
  return (
    <LoadedCar
      src={src}
      look={look}
      simple={simple}
      flipped={flipped}
      parts={parts}
      blob={blob}
    />
  );
}

/** Nothing, then after `ms` its children: a slow connection is waited for only so long. */
function Patience({
  ms,
  onGiveUp,
  children,
}: {
  ms: number;
  onGiveUp?: () => void;
  children: React.ReactNode;
}) {
  const [late, setLate] = React.useState(false);
  const giveUp = React.useRef(onGiveUp);
  giveUp.current = onGiveUp;
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setLate(true);
      giveUp.current?.();
    }, ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return late ? <>{children}</> : null;
}

export type BoardCarProps = {
  /** The model's address (`BOARD_CARS[].src`). */
  model: string;
  /**
   * A model to wear while this one loads (the driven car's): a car with no
   * paint to wait for shows in its own colours at once, in that shape.
   */
  standIn?: string;
  /** The body colour, and the school's plain colour when its paint is missing. */
  base: string;
  /** A school's paint for this model, or none. */
  wrap?: string | null;
  /** A school's (or a paid ad's) roof board, or none. */
  roof?: RoofArt | null;
  /** Plain materials and no shadows: the lighter picture. */
  simple: boolean;
  /** Its plate, on the car built in code. */
  plate: string;
  /** Lying on its roof, as an instructor turns a car over to close a way. */
  flipped?: boolean;
  /** Where the car hands its wheels and lamps to the scene's frame. */
  parts?: React.RefObject<CarParts | null>;
  /**
   * The car is on the table in its final look (true), or the wait for its
   * paint was given up (false). Said again for every new look.
   */
  onShown?: (painted: boolean) => void;
  /** The model could not be had: the car built in code stands in. */
  onModelFailed?: () => void;
  /** How long to wait for the paint before showing the car plain (ms). */
  patience?: number;
  /** The soft shadow under it (off for a car pictured on its own). */
  blob?: boolean;
  /** Its parts take the scene's shadows (default yes, as on the board). */
  receiveShadow?: boolean;
};

export function BoardCar({
  model: full,
  standIn: fullStandIn,
  base,
  wrap = null,
  roof = null,
  simple,
  plate,
  flipped = false,
  parts,
  onShown,
  onModelFailed,
  patience = CAR_PATIENCE,
  blob = true,
  receiveShadow = true,
}: BoardCarProps) {
  // Filtered as hard as the phone can: the car's sides are nearly always
  // seen at a slant, and that is where a school's lettering is.
  const anisotropy = simple ? 4 : 16;
  const waits = Boolean(wrap || roof);
  const shown = React.useRef(onShown);
  shown.current = onShown;
  // A phone draws the light copy (owner, 2026-12-21: decent-looking cars
  // that stay light). The full car that cannot be had (offline, never seen
  // here before: only the light copies are saved for offline) gives way to
  // the light one before the car built in code.
  const lite = liteModel(full);
  const [fullFailed, setFullFailed] = React.useState(false);
  React.useEffect(() => setFullFailed(false), [full]);
  const model = simple || fullFailed ? lite : full;
  const standIn =
    fullStandIn && (simple || fullFailed)
      ? liteModel(fullStandIn)
      : fullStandIn;
  const plainCar = (
    <React.Suspense fallback={null}>
      <LoadedCar
        src={model}
        look={{ base, wrap: null, roof: null }}
        simple={simple}
        flipped={flipped}
        parts={parts}
        blob={blob}
      />
    </React.Suspense>
  );
  // While the paint (or the model) comes: out of sight, then plain after
  // the wait; or, with nothing to wait for, the stand-in shape.
  const waiting = waits ? (
    <Patience ms={patience} onGiveUp={() => shown.current?.(false)}>
      {plainCar}
    </Patience>
  ) : standIn && standIn !== model ? (
    <React.Suspense fallback={null}>
      <LoadedCar
        src={standIn}
        look={{ base, wrap: null, roof: null }}
        simple={simple}
        flipped={flipped}
        parts={parts}
        blob={blob}
      />
    </React.Suspense>
  ) : null;
  return (
    <TakesShadows value={receiveShadow}>
      <Quietly
        key={model}
        fallback={
          <>
            <CarFromCode
              paint={base}
              plate={plate}
              simple={simple}
              parts={parts}
              shadows={!simple}
            />
            {blob && <CarBlob simple={simple} />}
          </>
        }
        onFail={() => {
          if (model !== lite) {
            setFullFailed(true);
            return;
          }
          onModelFailed?.();
          shown.current?.(false);
        }}
      >
        <React.Suspense fallback={waiting}>
          {/* The paint failed: the school's plain body colour. */}
          <Quietly fallback={plainCar} onFail={() => shown.current?.(false)}>
            <PaintedCar
              src={model}
              base={base}
              wrapUrl={wrap}
              roof={roof}
              anisotropy={anisotropy}
              simple={simple}
              flipped={flipped}
              parts={parts}
              blob={blob}
              onShown={() => shown.current?.(true)}
            />
          </Quietly>
        </React.Suspense>
      </Quietly>
    </TakesShadows>
  );
}
