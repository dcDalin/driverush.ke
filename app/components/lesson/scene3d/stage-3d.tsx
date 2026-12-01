/**
 * A theory scene in 3D, drawn over its 2.5D drawing (`custom/iso-stage.tsx`)
 * with the Model Town Board's own engine: three.js, the board's cars, its
 * light and the room its paint reflects, its quality tiers.
 *
 * The camera is the drawing's own (`app/lib/lesson/iso.ts`: no perspective,
 * the same turn and tilt, framed to the same box), so the 3D picture lies
 * exactly where the drawing was: the HTML laid over a scene (places to tap,
 * a flag) still sits on what it marks. The ground is the drawing's flat
 * (`ground.ts`); what stands on it comes from the stage's list
 * (`custom/uprights.ts`) and follows the drawing as it moves (`things.tsx`).
 *
 * Loaded lazily, only for a stage near the screen, on a device that can.
 */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type {
  Upright,
  UprightStore,
} from "~/components/lesson/custom/uprights";
import { type BoardTier, tierFor } from "~/lib/board/quality";
import { camera as isoCamera } from "~/lib/lesson/iso";

import {
  flatMatrix,
  type GroundPicture,
  groundStamp,
  pictureGround,
} from "./ground";
import {
  Billboard3D,
  Block3D,
  Boda3D,
  Model3D,
  Sign3D,
  Vehicle3D,
} from "./things";

const SLAB = "#3a3f3a";
/** The perspective camera's field of view to start from, degrees. */
const FOV = 20;
/** How far back the camera stands, in stage widths: the perspective's strength. */
const LENS_BACK = 2.4;

type Props = {
  store: UprightStore;
  svgRef: React.RefObject<SVGSVGElement | null>;
  groundRef: React.RefObject<SVGGElement | null>;
  yaw: number;
  box: { x: number; y: number; w: number; h: number };
  width: number;
  height: number;
  slab: number;
  /** Lie on the drawing to the pixel (no perspective). */
  exact: boolean;
  onLive: (live: boolean) => void;
};

function deviceTier(): BoardTier {
  const nav = navigator as Navigator & { deviceMemory?: number };
  let renderer: string | undefined;
  let maxTexture: number | undefined;
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (gl) {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = info
        ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
        : undefined;
      maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    // no answer: judged on the rest
  }
  return tierFor("auto", {
    memory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    renderer,
    maxTexture,
  });
}
let tierOnce: BoardTier | null = null;

export default function Stage3D(props: Props) {
  const [tier] = React.useState(() => (tierOnce ??= deviceTier()));
  const high = tier === "high";
  const { onLive } = props;
  React.useEffect(() => () => onLive(false), [onLive]);
  return (
    <Canvas
      orthographic
      frameloop="demand"
      camera={{ manual: true, near: 1, far: 6000 }}
      dpr={high ? [1, 2] : [1, 1.5]}
      shadows={high ? "soft" : false}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = high ? 0.82 : 0.95;
        gl.localClippingEnabled = true;
      }}
      style={{ position: "absolute", inset: 0 }}
      aria-hidden
    >
      <Scene {...props} tier={tier} />
    </Canvas>
  );
}

function Scene({
  store,
  svgRef,
  groundRef,
  yaw,
  box,
  width,
  height,
  slab,
  exact,
  onLive,
  tier,
}: Props & { tier: BoardTier }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const cam = React.useMemo(() => isoCamera(yaw), [yaw]);

  // The drawing's camera: right along the picture, up the picture, looking
  // down at its tilt. With `exact`, without perspective, so it lies on the
  // drawing to the pixel (HTML laid over it marks places); otherwise with a
  // little perspective, as the board's own camera has, framed to the same
  // box: far things a touch smaller, the near ones closer, as a real table
  // looks.
  const ortho = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const set = useThree((s) => s.set);
  const size = useThree((s) => s.size);
  const lens = React.useMemo(
    () => (exact ? null : new THREE.PerspectiveCamera(FOV, 1, 1, 8000)),
    [exact],
  );
  React.useLayoutEffect(() => {
    const right = new THREE.Vector3(cam.a, 0, cam.c);
    const up = new THREE.Vector3(-cam.b, cam.rise, -cam.d);
    const back = new THREE.Vector3().crossVectors(right, up);
    const turn = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(right, up, back),
    );
    if (lens) {
      // The box's middle, on the plane through the origin facing the camera.
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      const middle = right.clone().multiplyScalar(cx).addScaledVector(up, -cy);
      // Far enough back for a gentle perspective on any stage, a long
      // strip as a square one: the lens narrows to frame the same box.
      const distance = Math.max(box.w, box.h) * LENS_BACK;
      lens.fov = 2 * Math.atan(box.h / 2 / distance) * (180 / Math.PI);
      lens.aspect = box.w / box.h;
      lens.position.copy(middle).addScaledVector(back, distance);
      lens.quaternion.copy(turn);
      lens.near = Math.max(1, distance - 3000);
      lens.far = distance + 3000;
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld();
      set({ camera: lens });
      return;
    }
    ortho.position.copy(back).multiplyScalar(3000);
    ortho.quaternion.copy(turn);
    ortho.left = box.x;
    ortho.right = box.x + box.w;
    ortho.top = -box.y;
    ortho.bottom = -(box.y + box.h);
    ortho.near = 1;
    ortho.far = 6000;
    ortho.updateProjectionMatrix();
    ortho.updateMatrixWorld();
  }, [ortho, lens, set, cam, box.x, box.y, box.w, box.h, size.width]);

  // Nothing beyond the slab: a car driving off the end goes into the rest
  // of the road, as on the drawing.
  React.useEffect(() => {
    gl.clippingPlanes = [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.5),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), width + 0.5),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), 0.5),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), height + 0.5),
    ];
    return () => {
      gl.clippingPlanes = [];
    };
  }, [gl, width, height]);

  // The room the paint and the chrome reflect, as on the board.
  React.useEffect(() => {
    if (tier !== "high") return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = pmrem.fromScene(new RoomEnvironment(), 0.035);
    scene.environment = room.texture;
    scene.environmentIntensity = 0.5;
    return () => {
      scene.environment = null;
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, tier]);

  const reach = Math.max(width, height);
  const sun = React.useMemo(() => {
    const light = new THREE.DirectionalLight("#fff0d6", 3);
    light.position.set(
      width / 2 - reach * 0.7,
      reach * 1.0,
      height / 2 + reach * 0.55,
    );
    light.target.position.set(width / 2, 0, height / 2);
    light.castShadow = tier === "high";
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 4;
    light.shadow.bias = -0.0006;
    light.shadow.normalBias = 0.6;
    Object.assign(light.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 1,
      far: reach * 4,
    });
    return light;
  }, [width, height, reach, tier]);

  return (
    <>
      <hemisphereLight args={["#dfeaff", "#6a7a4a", 0.7]} />
      <primitive object={sun} />
      <primitive object={sun.target} />
      {slab > 0 ? (
        <mesh position={[width / 2, -slab / 2 - 0.05, height / 2]}>
          <boxGeometry args={[width, slab, height]} />
          <meshStandardMaterial color={SLAB} roughness={0.9} />
        </mesh>
      ) : null}
      <Ground
        svgRef={svgRef}
        groundRef={groundRef}
        width={width}
        height={height}
        tier={tier}
      />
      <React.Suspense fallback={null}>
        <Things store={store} groundRef={groundRef} tier={tier} yaw={yaw} />
        <Ready onLive={onLive} />
      </React.Suspense>
      <Pulse svgRef={svgRef} />
    </>
  );
}

/**
 * Draws frames only while something in the drawing moves (a track, a CSS
 * animation, a person walking), and for a moment after, so a still scene
 * costs a phone nothing.
 */
function Pulse({ svgRef }: { svgRef: React.RefObject<SVGSVGElement | null> }) {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    let frame = 0;
    let quietSince = performance.now();
    const tick = (now: number) => {
      const svg = svgRef.current;
      const moving =
        svg
          ?.getAnimations?.({ subtree: true })
          .some((a) => a.playState === "running") ?? false;
      if (moving) quietSince = now;
      // A second more after the last move: wheels settle, people stop.
      if (moving || now - quietSince < 1200) invalidate();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [svgRef, invalidate]);
  return null;
}

/** Says the 3D picture is up, once everything in it has loaded and drawn. */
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

function Ground({
  svgRef,
  groundRef,
  width,
  height,
  tier,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  groundRef: React.RefObject<SVGGElement | null>;
  width: number;
  height: number;
  tier: BoardTier;
}) {
  const gl = useThree((s) => s.gl);
  const [picture, setPicture] = React.useState<GroundPicture | null>(null);
  const take = React.useCallback(() => {
    const svg = svgRef.current;
    const ground = groundRef.current;
    if (!svg || !ground) return;
    const most = gl.capabilities.maxTextureSize;
    const scale = Math.min(
      tier === "high" ? 6 : 3.5,
      Math.min(most, 4096) / Math.max(width, height),
    );
    void pictureGround(svg, ground, width, height, scale)
      .then(setPicture)
      .catch(() => {});
  }, [svgRef, groundRef, gl, width, height, tier]);

  React.useEffect(() => {
    take();
    // Taken again when the ground is drawn differently (not when something
    // standing on it moves).
    const ground = groundRef.current;
    if (!ground) return;
    let last = groundStamp(ground);
    let timer = 0;
    const observer = new MutationObserver((records) => {
      if (
        records.every((r) => (r.target as Element).closest?.("[data-upright]"))
      ) {
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const now = groundStamp(ground);
        if (now !== last) {
          last = now;
          take();
        }
      }, 120);
    });
    observer.observe(ground, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [take, groundRef]);

  const base = React.useMemo(() => {
    if (!picture) return null;
    const texture = new THREE.CanvasTexture(picture.base);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return texture;
  }, [picture, gl]);
  React.useEffect(() => () => base?.dispose(), [base]);

  if (!picture || !base) return null;
  return (
    <>
      <mesh
        position={[width / 2, 0, height / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial map={base} roughness={0.92} metalness={0} />
      </mesh>
      {picture.layers.map((layer, i) => (
        <Layer key={i} layer={layer} groundRef={groundRef} />
      ))}
    </>
  );
}

/** A moving part of the ground, sliding as the drawing's does. */
function Layer({
  layer,
  groundRef,
}: {
  layer: GroundPicture["layers"][number];
  groundRef: React.RefObject<SVGGElement | null>;
}) {
  const gl = useThree((s) => s.gl);
  const texture = React.useMemo(() => {
    const t = new THREE.CanvasTexture(layer.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return t;
  }, [layer.canvas, gl]);
  React.useEffect(() => () => texture.dispose(), [texture]);
  const mesh = React.useRef<THREE.Mesh>(null);
  useFrame(() => {
    const ground = groundRef.current;
    const m = ground ? flatMatrix(layer.el, ground) : null;
    if (!m || !mesh.current) return;
    const cx = layer.box.x + layer.box.w / 2;
    const cy = layer.box.y + layer.box.h / 2;
    mesh.current.position.set(
      m.a * cx + m.c * cy + m.e,
      0.06,
      m.b * cx + m.d * cy + m.f,
    );
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[layer.box.w, layer.box.h]} />
      <meshStandardMaterial
        map={texture}
        transparent
        alphaTest={0.02}
        roughness={0.92}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

function Things({
  store,
  groundRef,
  tier,
  yaw,
}: {
  store: UprightStore;
  groundRef: React.RefObject<SVGGElement | null>;
  tier: BoardTier;
  yaw: number;
}) {
  const items = React.useSyncExternalStore(
    store.subscribe,
    store.list,
    store.list,
  );
  const ground = groundRef.current;
  if (!ground) return null;
  // Signs turn their faces to the camera's side of the road: the
  // camera's back, along the ground, is (-c, a).
  const cam = isoCamera(yaw);
  const facing = Math.atan2(-cam.c, cam.a);
  return (
    <>
      {items.map((item) => (
        <Thing3D
          key={item.id}
          item={item}
          ground={ground}
          tier={tier}
          facing={facing}
        />
      ))}
    </>
  );
}

function Thing3D({
  item,
  ground,
  tier,
  facing,
}: {
  item: Upright;
  ground: SVGGElement;
  tier: BoardTier;
  facing: number;
}) {
  switch (item.kind) {
    case "vehicle":
      return <Vehicle3D item={item} ground={ground} tier={tier} />;
    case "model":
      return <Model3D item={item} ground={ground} tier={tier} />;
    case "boda":
      return <Boda3D item={item} ground={ground} tier={tier} />;
    case "sign":
      return <Sign3D item={item} ground={ground} tier={tier} facing={facing} />;
    case "block":
      return <Block3D item={item} tier={tier} />;
    case "billboard":
      return <Billboard3D item={item} ground={ground} />;
  }
}
