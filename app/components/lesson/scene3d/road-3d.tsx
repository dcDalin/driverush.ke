/**
 * The course road in 3D (`road/theory-road.tsx`), on the Model Town Board's
 * engine: real tar, the red murram shoulder of a Kenyan road and grass
 * (photographed surfaces from Poly Haven, with their bumps and shine;
 * `npm run build:road-textures`), painted lines, gantries standing over the
 * road, the trees, lamps and houses of `road-scenery.ts` as models, and the
 * board's own saloon in the visiting school's livery driving stop to stop.
 *
 * One canvas the height of the screen rides down the road as the page
 * scrolls, and the camera shows the part of the road behind it. The camera
 * is the road drawing's own (`iso.ts`, turned 0, no perspective), so the
 * stops, labels and signs laid over the road in HTML sit exactly where they
 * did on the drawing. The drawing stays underneath, shown until this is up
 * and on a phone with no 3D.
 */
import { Canvas, useLoader, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

import {
  loadPicture,
  loadWrap,
  wearWrap,
} from "~/components/board/board-sponsor";
import { carFromGltf } from "~/components/board/car-glb";
import type { CarModel } from "~/components/board/car-model";
import { wearTopBoard } from "~/components/board/top-board";
import { carPoses } from "~/components/lesson/road/livery-car";
import { BOARD_CARS } from "~/lib/board/cars";
import { CAR_COLORS } from "~/lib/board/full-board";
import { type BoardTier, tierFor } from "~/lib/board/quality";
import type { Sponsor } from "~/lib/board/school-catalog";
import { camera as isoCamera } from "~/lib/lesson/iso";
import { type Pose, ROAD, type Road } from "~/lib/lesson/road";
import type { Scenery } from "~/lib/lesson/road-scenery";
import { SturdyGLTFLoader } from "~/lib/sturdy-loaders";
import { cn } from "~/lib/utils";

import { PlacedModel, rollWheels } from "./things";

const DEG = Math.PI / 180;
/** The road's car is 46 units long; the saloon is 3.94 m. */
const UNITS_PER_METRE = 46 / 3.94;
/** How much road one tile of each surface covers, in road units. */
const TILE = { tar: 40, murram: 30, grass: 46 } as const;

/**
 * The grass picture is a light, yellow green; lit, it read pale beside
 * the board's deep green (`#177a2e`) the page shows while 3D loads. The
 * tint takes it there: less red, a little less green.
 */
const GRASS_TINT = "#4fb3c4";
const YELLOW = "#e6b01c";
/** Bump when `npm run build:road-textures` makes new pictures. */
const ROAD_TEXTURES_V = 3;
const WHITE = "#f4f4ee";
/** How tall a gantry stands (as the drawing's). */
const GANTRY = 44;

export type RoadMark =
  | { kind: "stop-line"; x: number; y: number; w: number }
  | { kind: "chequers"; x: number; y: number; w: number };

type Props = {
  frameRef: React.RefObject<HTMLElement | null>;
  carRef: React.RefObject<SVGGElement | null>;
  road: Road;
  scenery: readonly Scenery[];
  marks: readonly RoadMark[];
  gates: readonly { x: number; y: number }[];
  sponsor: Sponsor | null;
  compact: boolean;
  onLive: (live: boolean) => void;
};

function deviceTier(): BoardTier {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return tierFor("auto", {
    memory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
  });
}

/**
 * How much road the canvas draws above and below the screen (a share of the
 * screen's height): a phone scrolls the page before the page's code hears of
 * it, and the extra keeps the edge of the canvas off the screen meanwhile.
 */
const OVERSCAN = 0.2;

/** Moves the camera and the sun to a slice of road (CSS pixels down it). */
type Mover = (top: number) => void;

export default function Road3D(props: Props) {
  const { frameRef, road, compact, onLive } = props;
  const box = React.useRef<HTMLDivElement>(null);
  const [tier] = React.useState(deviceTier);
  // The canvas's size; where it is down the road is set straight on it as
  // the page scrolls (no React render per scroll, so a jump down the road
  // draws its new slice in the same frame).
  const [size, setSize] = React.useState({ height: 0, width: 0 });
  const top = React.useRef(0);
  const mover = React.useRef<Mover | null>(null);
  // It fades in over the road's drawing, a crossfade rather than a swap.
  const [shown, setShown] = React.useState(false);
  const live = React.useCallback(
    (on: boolean) => {
      setShown(on);
      onLive(on);
    },
    [onLive],
  );
  React.useEffect(() => () => onLive(false), [onLive]);
  React.useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const el = frameRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const over = Math.round(window.innerHeight * OVERSCAN);
      const height = Math.min(rect.height, window.innerHeight + over * 2);
      const at = Math.max(0, Math.min(rect.height - height, -rect.top - over));
      top.current = at;
      if (box.current) {
        box.current.style.transform = `translateY(${at.toFixed(1)}px)`;
      }
      mover.current?.(at);
      setSize((s) =>
        s.height === height && s.width === rect.width
          ? s
          : { height, width: rect.width },
      );
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [frameRef]);

  const unit = size.width / ROAD.width || 1;
  return (
    <div
      ref={box}
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-0 left-0 w-full",
        compact && "theory-road-art",
      )}
      style={{
        height: size.height || "100%",
        transform: `translateY(${top.current.toFixed(1)}px)`,
        opacity: shown ? 1 : 0,
        transition: "opacity 500ms ease",
      }}
    >
      {size.height > 0 ? (
        <Canvas
          orthographic
          frameloop="demand"
          shadows={tier === "high" ? "percentage" : false}
          camera={{ manual: true, near: 1, far: 8000 }}
          dpr={tier === "high" ? [1, 2] : [1, 1.5]}
          gl={{ antialias: true, alpha: true }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 0.95;
          }}
        >
          <Rig
            road={road}
            unit={unit}
            height={size.height}
            top={top}
            mover={mover}
            tier={tier}
          />
          <Room tier={tier} />
          <World {...props} tier={tier} onLive={live} />
        </Canvas>
      ) : null}
    </div>
  );
}

/**
 * Everything on the road. Memoised: it does not change as the page
 * scrolls, so a scroll never re-renders the scene.
 */
const World = React.memo(function World(props: Props & { tier: BoardTier }) {
  const { tier } = props;
  return (
    <React.Suspense fallback={null}>
      <Surfaces road={props.road} compact={props.compact} tier={tier} />
      <Marks marks={props.marks} />
      <Gantries gates={props.gates} tier={tier} />
      {props.scenery.map((thing, i) => (
        <PlacedModel
          key={i}
          name={thing.name}
          x={thing.x}
          y={thing.y}
          heading={thing.heading}
          size={thing.size}
          tier={tier}
        />
      ))}
      <SchoolCar carRef={props.carRef} sponsor={props.sponsor} tier={tier} />
      <Ready onLive={props.onLive} />
    </React.Suspense>
  );
});

/**
 * The road drawing's camera showing the slice of road behind the canvas,
 * and the sun over it with its shadows fitted there. A scroll moves both
 * and draws at once (`mover`), in the frame the canvas moved in.
 */
function Rig({
  road,
  unit,
  height,
  top,
  mover,
  tier,
}: {
  road: Road;
  /** CSS pixels to a road unit. */
  unit: number;
  /** The canvas's height (CSS pixels). */
  height: number;
  top: React.RefObject<number>;
  mover: React.RefObject<Mover | null>;
  tier: BoardTier;
}) {
  const get = useThree((s) => s.get);
  const sun = React.useMemo(() => {
    const light = new THREE.DirectionalLight("#fff0d6", 3);
    light.castShadow = tier === "high";
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 4;
    light.shadow.bias = -0.0006;
    light.shadow.normalBias = 0.6;
    return light;
  }, [tier]);

  React.useLayoutEffect(() => {
    const cam = isoCamera(0);
    const right = new THREE.Vector3(cam.a, 0, cam.c);
    const up = new THREE.Vector3(-cam.b, cam.rise, -cam.d);
    const back = new THREE.Vector3().crossVectors(right, up);
    const aim = (camera: THREE.OrthographicCamera, from: number) => {
      // Back beyond the far end of the road, so all of it is in front.
      camera.position.copy(back).multiplyScalar(4000 + road.height);
      camera.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(right, up, back),
      );
      camera.left = 0;
      camera.right = ROAD.width;
      camera.top = -from / unit;
      camera.bottom = -(from + height) / unit;
      camera.near = 1;
      camera.far = 8000 + road.height * 3;
      camera.updateProjectionMatrix();
      // The ground under the middle of the slice (screen y = z · sin pitch).
      const tall = height / unit;
      const z = (from / unit + tall / 2) / cam.d;
      const reach = Math.max(ROAD.width, tall / cam.d) * 0.75;
      sun.position.set(ROAD.width / 2 - 260, 360, z + 200);
      sun.target.position.set(ROAD.width / 2, 0, z);
      sun.target.updateMatrixWorld();
      Object.assign(sun.shadow.camera, {
        left: -reach,
        right: reach,
        top: reach,
        bottom: -reach,
        near: 1,
        far: 1400,
      });
      sun.shadow.camera.updateProjectionMatrix();
    };
    const state = get();
    aim(state.camera as THREE.OrthographicCamera, top.current);
    state.invalidate();
    mover.current = (from) => {
      const now = get();
      aim(now.camera as THREE.OrthographicCamera, from);
      now.gl.render(now.scene, now.camera);
    };
    return () => {
      mover.current = null;
    };
  }, [get, road.height, unit, height, top, mover, sun]);

  return (
    <>
      <hemisphereLight args={["#e6efff", "#7a8a5a", 0.85]} />
      <primitive object={sun} />
      <primitive object={sun.target} />
    </>
  );
}

function Room({ tier }: { tier: BoardTier }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  React.useEffect(() => {
    if (tier !== "high") return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = pmrem.fromScene(new RoomEnvironment(), 0.035);
    scene.environment = room.texture;
    scene.environmentIntensity = 0.45;
    return () => {
      scene.environment = null;
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, tier]);
  return null;
}

function Ready({ onLive }: { onLive: (live: boolean) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    let n = 0;
    let frame = 0;
    const step = () => {
      invalidate();
      n += 1;
      if (n < 4) frame = requestAnimationFrame(step);
      else onLive(true);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [invalidate, onLive]);
  return null;
}

// ---- the road's surfaces ------------------------------------------------------------

type Maps = {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
};

function useSurface(name: "tar" | "murram" | "grass"): Maps {
  const loaded = useLoader(THREE.TextureLoader, [
    `/assets/lesson/road/${name}-diff.webp?v=${ROAD_TEXTURES_V}`,
    `/assets/lesson/road/${name}-nor.webp?v=${ROAD_TEXTURES_V}`,
    `/assets/lesson/road/${name}-rough.webp?v=${ROAD_TEXTURES_V}`,
  ]);
  const [map, normalMap, roughnessMap] = loaded as [
    THREE.Texture,
    THREE.Texture,
    THREE.Texture,
  ];
  return React.useMemo(() => {
    for (const t of [map, normalMap, roughnessMap]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    }
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, normalMap, roughnessMap };
  }, [map, normalMap, roughnessMap]);
}

/**
 * A strip along the road's centre line: `offset` to the side of it (the
 * car's left is +), `width` wide, `lift` above the ground. Its texture
 * runs along it, one tile every `tile` units.
 */
function ribbon(
  road: Road,
  offset: number,
  width: number,
  lift: number,
  tile: number,
) {
  const s = road.samples;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < s.length; i += 1) {
    const a = s[Math.max(0, i - 1)]!;
    const b = s[Math.min(s.length - 1, i + 1)]!;
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    // Left of a heading down the page is the viewer's right (+x).
    const nx = -ty;
    const ny = tx;
    const p = s[i]!;
    for (const side of [-0.5, 0.5]) {
      const o = offset + side * width;
      positions.push(p.x + nx * o * -1, lift, p.y + ny * o * -1);
      uvs.push((side + 0.5) * (width / tile), p.at / tile);
    }
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // Always facing up, whichever way the strip was wound.
  const normals = geometry.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < normals.count; i += 1) normals.setXYZ(i, 0, 1, 0);
  return geometry;
}

/** A broken white line: a dash, a gap. */
function dashTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 4, 32);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  return t;
}

function Surfaces({
  road,
  compact,
  tier,
}: {
  road: Road;
  compact: boolean;
  tier: BoardTier;
}) {
  const tar = useSurface("tar");
  const murram = useSurface("murram");
  const grass = useSurface("grass");
  const shadow = tier === "high";
  const half = ROAD.roadWidth / 2;
  const made = React.useMemo(() => {
    const ground = new THREE.PlaneGeometry(ROAD.width + 200, road.height + 200);
    const g = grass.map.clone();
    const gn = grass.normalMap.clone();
    const gr = grass.roughnessMap.clone();
    for (const t of [g, gn, gr]) {
      t.repeat.set(
        (ROAD.width + 200) / TILE.grass,
        (road.height + 200) / TILE.grass,
      );
      t.needsUpdate = true;
    }
    return {
      ground,
      groundMaps: { map: g, normalMap: gn, roughnessMap: gr },
      shoulder: ribbon(road, 0, ROAD.roadWidth + 26, 0.2, TILE.murram),
      tar: ribbon(road, 0, ROAD.roadWidth - 2, 0.4, TILE.tar),
      // The yellow edge lines at the tar's very edge, 3 units wide, as
      // the drawing paints them.
      edges: [
        ribbon(road, -(half - 1.5), 3, 0.5, 20),
        ribbon(road, half - 1.5, 3, 0.5, 20),
      ],
      centre: ribbon(road, 0, 2.8, 0.5, 26),
      dash: dashTexture(),
    };
  }, [road, grass, half]);
  return (
    <>
      {compact ? null : (
        <mesh
          geometry={made.ground}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[ROAD.width / 2, 0, road.height / 2]}
          receiveShadow={shadow}
        >
          <meshStandardMaterial
            {...made.groundMaps}
            color={GRASS_TINT}
            roughness={1}
          />
        </mesh>
      )}
      <mesh geometry={made.shoulder} receiveShadow={shadow}>
        <meshStandardMaterial
          {...murram}
          color="#ffffff"
          roughness={1}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={made.tar} receiveShadow={shadow}>
        <meshStandardMaterial
          {...tar}
          color="#a3a3a3"
          roughness={0.95}
          side={THREE.DoubleSide}
        />
      </mesh>
      {made.edges.map((edge, i) => (
        <mesh key={i} geometry={edge} receiveShadow={shadow}>
          <meshStandardMaterial
            color={YELLOW}
            emissive={YELLOW}
            emissiveIntensity={0.15}
            roughness={0.6}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      <mesh geometry={made.centre} receiveShadow={shadow}>
        <meshStandardMaterial
          color={WHITE}
          alphaMap={made.dash}
          transparent
          alphaTest={0.5}
          roughness={0.7}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  );
}

function checkerTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    for (let x = 0; x < 16; x += 1) {
      for (let y = 0; y < 2; y += 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? "#1b1d22" : "#f4f4f4";
        ctx.fillRect(x * 4, y * 8, 4, 8);
      }
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Marks({ marks }: { marks: readonly RoadMark[] }) {
  const checker = React.useMemo(() => checkerTexture(), []);
  return (
    <>
      {marks.map((mark, i) =>
        mark.kind === "stop-line" ? (
          <mesh
            key={i}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[mark.x + mark.w / 2, 0.55, mark.y + 1.75]}
            receiveShadow
          >
            <planeGeometry args={[mark.w, 3.5]} />
            <meshStandardMaterial color={WHITE} roughness={0.7} />
          </mesh>
        ) : (
          <mesh
            key={i}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[mark.x + mark.w / 2, 0.55, mark.y + 4.2]}
            receiveShadow
          >
            <planeGeometry args={[mark.w, 8.4]} />
            <meshStandardMaterial map={checker} roughness={0.7} />
          </mesh>
        ),
      )}
    </>
  );
}

function Gantries({
  gates,
  tier,
}: {
  gates: readonly { x: number; y: number }[];
  tier: BoardTier;
}) {
  const steel = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#8b9098",
        roughness: 0.35,
        metalness: 0.75,
      }),
    [],
  );
  const span = ROAD.roadWidth + 26;
  return (
    <>
      {gates.map((gate, i) => (
        <group key={i} position={[gate.x, 0, gate.y]}>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              material={steel}
              position={[side * (span / 2), GANTRY / 2, 0]}
              castShadow={tier === "high"}
            >
              <cylinderGeometry args={[1.6, 1.8, GANTRY, 12]} />
            </mesh>
          ))}
          <mesh
            material={steel}
            position={[0, GANTRY, 0]}
            castShadow={tier === "high"}
          >
            <boxGeometry args={[span + 6, 4, 4]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ---- the school's car ----------------------------------------------------------------

function SchoolCar({
  carRef,
  sponsor,
  tier,
}: {
  carRef: React.RefObject<SVGGElement | null>;
  sponsor: Sponsor | null;
  tier: BoardTier;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const saloon = BOARD_CARS.find((c) => c.id === "saloon") ?? BOARD_CARS[0];
  const gltf = useLoader(SturdyGLTFLoader, saloon.src, (loader) => {
    (loader as SturdyGLTFLoader).setMeshoptDecoder(MeshoptDecoder);
  });
  const base = sponsor?.livery?.base ?? CAR_COLORS.player;
  const holder = React.useMemo(() => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const model = carFromGltf(gltf.scene, {
      paint: new THREE.Color(base).getHex(),
      simple: tier === "low",
    });
    model.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = tier === "high";
    });
    body.add(model);
    group.add(body);
    group.scale.setScalar(UNITS_PER_METRE);
    group.userData = { model, body };
    group.visible = false;
    return group;
  }, [gltf, base, tier]);

  // The school's wrap and roof board, as the board puts them on.
  const wrapUrl = sponsor?.livery?.cars.saloon?.hi ?? null;
  React.useEffect(() => {
    if (!wrapUrl) return;
    let alive = true;
    let texture: THREE.Texture | null = null;
    void loadWrap(wrapUrl, 8).then((loaded) => {
      if (!alive) return loaded.dispose();
      texture = loaded;
      wearWrap(holder, loaded, base);
      invalidate();
    });
    return () => {
      alive = false;
      wearWrap(holder, null, base);
      texture?.dispose();
    };
  }, [holder, wrapUrl, base, invalidate]);
  const board = sponsor?.topBoard ?? null;
  React.useEffect(() => {
    if (!board) return;
    let alive = true;
    let texture: THREE.Texture | null = null;
    void loadPicture(board.src, 8).then((loaded) => {
      if (!alive) return loaded.dispose();
      texture = loaded;
      wearTopBoard(holder, board, loaded);
      invalidate();
    });
    return () => {
      alive = false;
      wearTopBoard(holder, null, null);
      texture?.dispose();
    };
  }, [holder, board, invalidate]);

  // Each frame of the page: where the road's car is, and how it moves.
  React.useEffect(() => {
    let frame = 0;
    let last: Pose | null = null;
    let speed = 0;
    let accel = 0;
    let steer = 0;
    let pitch = 0;
    let then = performance.now();
    const { model, body } = holder.userData as {
      model: CarModel;
      body: THREE.Group;
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.max(1 / 240, Math.min(0.1, (now - then) / 1000));
      then = now;
      const group = carRef.current;
      const pose = group ? carPoses.get(group) : undefined;
      if (!pose) return;
      holder.visible = true;
      holder.position.set(pose.x, 0.6, pose.y);
      const heading = (90 + pose.angle) * DEG;
      holder.rotation.y = -(heading / DEG + 90) * DEG;
      if (last) {
        const moved = Math.hypot(pose.x - last.x, pose.y - last.y);
        const metres = moved / UNITS_PER_METRE;
        const v = metres / dt;
        accel += ((v - speed) / dt - accel) * (1 - Math.exp(-dt * 6));
        speed += (v - speed) * (1 - Math.exp(-dt * 10));
        rollWheels(model, metres);
        const turn = ((pose.angle - last.angle) * DEG) / dt;
        const want =
          speed > 0.3
            ? Math.max(-0.45, Math.min(0.45, Math.atan((2.6 * turn) / speed)))
            : steer * 0.9;
        steer += (want - steer) * (1 - Math.exp(-dt * 12));
        for (const hub of model.userData.steering) hub.rotation.y = -steer;
        const p = Math.max(-0.03, Math.min(0.025, accel * 0.0035));
        pitch += (p - pitch) * (1 - Math.exp(-dt * 8));
        body.rotation.x = pitch;
        model.userData.tail.emissiveIntensity =
          accel < -1.2 && speed > 0.3 ? 2.6 : 0.5;
        if (
          moved > 0.001 ||
          Math.abs(steer) > 0.002 ||
          Math.abs(pitch) > 0.001
        ) {
          invalidate();
        }
      } else {
        invalidate();
      }
      last = pose;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [holder, carRef, invalidate]);

  return <primitive object={holder} />;
}
