/**
 * Your car's mirrors, for the mirror block: each one is a real camera at
 * the mirror, looking back along its aim with exactly its view across
 * (`half` each side), rendered small into a texture and shown flipped,
 * as a mirror shows it, in a mirror's frame laid over the top of the
 * picture (left door, inside, right door, as you see them from the seat).
 * What a mirror's camera holds is what its cone holds, so the picture and
 * the block's answer (`seenBy`) agree.
 *
 * Cheap on purpose: a small picture a mirror (a camera drawing into its
 * own render target just before the picture draws), made only for the
 * mirrors being looked in, and only when the scene draws (it stands still,
 * so that is on a change). The glass had shown black (owner, 2026-12-05:
 * "some labs are incomplete"): its material kept the empty glass's grey,
 * and the sky, painted by the page behind the canvas, was not in the
 * picture; each mirror now paints its own sky.
 *
 * `MirrorCone` lays a mirror's view on the road as a pale fan (seen by
 * the main camera only: it is on layer 1, the mirrors look at layer 0).
 */
import { Hud, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

export type MirrorRig = {
  id: string;
  /** Where the glass is (m) and its height above the road. */
  x: number;
  z: number;
  height: number;
  /** Degrees from straight back, + to the car's right (the car heads −z). */
  aim: number;
  /** Degrees each side of the aim it shows. */
  half: number;
  /** Degrees it shows top to bottom, and how far it looks down. */
  tall: number;
  down: number;
  /** Nothing nearer than this (m) shows: the inside mirror looks past the car's own body. */
  near: number;
  /** Where its frame sits over the picture. */
  place: "left" | "inside" | "right";
};

const DEG = Math.PI / 180;
/** The layer the main camera alone sees (the cones). */
export const MAIN_ONLY = 1;

/** How wide a mirror's view is for its height. */
const aspectOf = (rig: MirrorRig) =>
  Math.tan(rig.half * DEG) / Math.tan((rig.tall / 2) * DEG);

/** The sky a mirror shows (the page's own is painted behind the canvas). */
const MIRROR_SKY = new THREE.Color("#a8c6e4");
const clearWas = new THREE.Color();

/** The pixels a mirror's picture is drawn at (square; shown stretched to the glass). */
const MIRROR_PIXELS = 192;

/**
 * A mirror's eye: a camera at the glass, looking back along its aim,
 * drawing the scene (layer 0: not the cones) into its own target. While
 * the scene runs it draws every other frame, as the board's rear-view
 * mirror skips frames (`board/table/mirror.tsx`): a mirror is small, and
 * half the rate does not show, where three extra scenes a frame would. The
 * mirrors take turns (`turn`), so a frame draws at most two of three. Hands
 * its picture up (`onPicture`).
 */
function MirrorEye({
  rig,
  turn,
  onPicture,
}: {
  rig: MirrorRig;
  /** Which frames it draws on: even or odd. */
  turn: number;
  onPicture: (id: string, picture: THREE.Texture | null) => void;
}) {
  const frames = React.useRef(0);
  const camera = React.useRef<THREE.PerspectiveCamera>(null!);
  // Made in the effect that frees it, so React's second run in
  // development (mount, unmount, mount) never frees the one in use.
  const [target, setTarget] = React.useState<THREE.WebGLRenderTarget | null>(
    null,
  );
  React.useEffect(() => {
    const made = new THREE.WebGLRenderTarget(MIRROR_PIXELS, MIRROR_PIXELS);
    made.texture.colorSpace = THREE.SRGBColorSpace;
    setTarget(made);
    return () => {
      setTarget(null);
      made.dispose();
    };
  }, []);
  React.useLayoutEffect(() => {
    const cam = camera.current;
    cam.layers.set(0);
    cam.position.set(rig.x, rig.height, rig.z);
    const dx = Math.sin(rig.aim * DEG);
    const dz = Math.cos(rig.aim * DEG);
    cam.lookAt(
      rig.x + dx * 10,
      rig.height - 10 * Math.tan(rig.down * DEG),
      rig.z + dz * 10,
    );
    cam.updateMatrixWorld(true);
  }, [rig]);
  React.useEffect(() => {
    if (!target) return;
    onPicture(rig.id, target.texture);
    return () => onPicture(rig.id, null);
  }, [rig.id, target, onPicture]);
  useFrame(({ gl, scene, frameloop }) => {
    if (!target) return;
    const count = frames.current;
    frames.current += 1;
    // Only a scene that is running skips: one drawn on demand draws few
    // frames, each of which may be its last, so each one draws the mirror.
    // Its first frame always draws, so a picture is there at once.
    if (frameloop === "always" && count > 0 && (count + turn) % 2 !== 0) {
      return;
    }
    // The sun's shadow picture from this frame is good enough here.
    const auto = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    const was = gl.getRenderTarget();
    // The page paints the sky behind the canvas: a mirror paints its own.
    gl.getClearColor(clearWas);
    const alphaWas = gl.getClearAlpha();
    gl.setClearColor(MIRROR_SKY, 1);
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, camera.current);
    gl.setRenderTarget(was);
    gl.setClearColor(clearWas, alphaWas);
    gl.shadowMap.autoUpdate = auto;
  }, -0.5);
  return (
    <PerspectiveCamera
      ref={camera}
      manual
      fov={rig.tall}
      aspect={aspectOf(rig)}
      near={rig.near}
      far={400}
    />
  );
}

/** A rounded rectangle, its UVs across its box, flipped left to right. */
function glassGeometry(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 6);
  const pos = g.attributes.position!;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    uv[i * 2] = 1 - (pos.getX(i) - x) / w;
    uv[i * 2 + 1] = (pos.getY(i) - y) / h;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * Renders each shown mirror's view and lays the three frames over the
 * picture. Tapping a frame looks in it (`onTap`); the block's own
 * buttons do the same for a keyboard or a screen reader.
 */
export function MirrorHud({
  rigs,
  shown,
  onTap,
}: {
  rigs: readonly MirrorRig[];
  shown: readonly string[];
  onTap?: (id: string) => void;
}) {
  const { size, invalidate } = useThree();
  const [pictures, setPictures] = React.useState<
    Readonly<Record<string, THREE.Texture>>
  >({});
  const onPicture = React.useCallback(
    (id: string, picture: THREE.Texture | null) =>
      setPictures((all) => {
        const next = { ...all };
        if (picture) next[id] = picture;
        else delete next[id];
        return next;
      }),
    [],
  );
  const views = React.useMemo(
    () => rigs.map((rig) => ({ rig, aspect: aspectOf(rig) })),
    [rigs],
  );
  React.useEffect(() => {
    invalidate();
  }, [shown, invalidate]);

  // The frames, in pixels from the picture's middle.
  const W = size.width;
  const H = size.height;
  const pad = Math.max(8, W * 0.02);
  const frames = views.map((v) => {
    const inside = v.rig.place === "inside";
    const w = W * (inside ? 0.3 : 0.27);
    const h = w / (inside ? Math.max(2.4, v.aspect) : Math.max(1.4, v.aspect));
    const x =
      v.rig.place === "left"
        ? -W / 2 + pad + w / 2
        : v.rig.place === "right"
          ? W / 2 - pad - w / 2
          : 0;
    const y = H / 2 - pad - h / 2 - (inside ? 0 : h * 0.18);
    return { v, w, h, x, y, r: inside ? h * 0.45 : h * 0.28 };
  });
  return (
    <>
      {/* Only the mirrors looked in draw anything. */}
      {views
        .filter((v) => shown.includes(v.rig.id))
        .map((v, i) => (
          <MirrorEye
            key={v.rig.id}
            rig={v.rig}
            turn={i % 2}
            onPicture={onPicture}
          />
        ))}
      <Hud renderPriority={1}>
        <OrthographicCamera
          makeDefault
          left={-W / 2}
          right={W / 2}
          top={H / 2}
          bottom={-H / 2}
          position={[0, 0, 10]}
          near={0.1}
          far={100}
        />
        {frames.map((f) => (
          <MirrorFrame
            key={f.v.rig.id}
            {...f}
            texture={
              shown.includes(f.v.rig.id) ? (pictures[f.v.rig.id] ?? null) : null
            }
            onTap={onTap ? () => onTap(f.v.rig.id) : undefined}
          />
        ))}
      </Hud>
    </>
  );
}

function MirrorFrame({
  w,
  h,
  x,
  y,
  r,
  texture,
  onTap,
}: {
  w: number;
  h: number;
  x: number;
  y: number;
  r: number;
  texture: THREE.Texture | null;
  onTap?: () => void;
}) {
  const rim = Math.max(3, w * 0.035);
  const glass = React.useMemo(() => glassGeometry(w, h, r), [w, h, r]);
  const frame = React.useMemo(
    () => glassGeometry(w + rim * 2, h + rim * 2, r + rim),
    [w, h, r, rim],
  );
  const gl = useThree((s) => s.gl);
  const tap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onTap?.();
  };
  return (
    <group position={[x, y, 0]}>
      <mesh
        geometry={frame}
        onClick={onTap ? tap : undefined}
        onPointerOver={() => {
          if (onTap) gl.domElement.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          gl.domElement.style.cursor = "";
        }}
      >
        <meshBasicMaterial color="#121418" toneMapped={false} />
      </mesh>
      <mesh geometry={glass} position={[0, 0, 0.5]}>
        {texture ? (
          <meshBasicMaterial
            // A material of its own (keyed), never the grey one's with a
            // picture added: that kept its grey and drew the glass black.
            key="picture"
            color="#ffffff"
            // The picture is its mirror's render target's: never freed
            // with this material.
            dispose={null}
            map={texture}
            toneMapped={false}
          />
        ) : (
          <meshBasicMaterial key="empty" color="#3a414b" toneMapped={false} />
        )}
      </mesh>
    </group>
  );
}

/** A mirror's view laid on the road: a pale fan from the glass, `reach` metres back. */
export function MirrorCone({
  rig,
  reach = 22,
  colour,
}: {
  rig: MirrorRig;
  reach?: number;
  colour: string;
}) {
  const points = React.useMemo(() => {
    const pts: number[] = [];
    const steps = 8;
    const at = (deg: number) => [
      rig.x + Math.sin(deg * DEG) * reach,
      0.06,
      rig.z + Math.cos(deg * DEG) * reach,
    ];
    for (let i = 0; i < steps; i += 1) {
      const a = rig.aim - rig.half + (2 * rig.half * i) / steps;
      const b = rig.aim - rig.half + (2 * rig.half * (i + 1)) / steps;
      pts.push(rig.x, 0.06, rig.z, ...at(b), ...at(a));
    }
    return new Float32Array(pts);
  }, [rig, reach]);
  const ref = React.useRef<THREE.Mesh>(null);
  React.useLayoutEffect(() => {
    ref.current?.layers.set(MAIN_ONLY);
  }, []);
  return (
    <mesh ref={ref} renderOrder={2}>
      <bufferGeometry key={points.length}>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <meshBasicMaterial
        color={colour}
        transparent
        opacity={0.34}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** Lets the main camera see the cones' layer too. */
export function SeeCones() {
  const camera = useThree((s) => s.camera);
  React.useLayoutEffect(() => {
    camera.layers.enable(MAIN_ONLY);
  }, [camera]);
  return null;
}
