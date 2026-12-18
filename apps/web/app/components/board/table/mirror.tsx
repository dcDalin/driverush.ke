/**
 * The rear-view mirror: while the car backs up (a parking bay, a reverse
 * out of one), a small mirror at the top of the screen shows the road behind
 * it, as a driver's mirror would. High tier only: it draws the table a
 * second time.
 *
 *  - `<MirrorCamera>` stands just behind the car's roof, looking back, and
 *    draws into a small picture (drei `useFBO`, made by the scene) every
 *    second frame, only while the mirror shows.
 *  - `<MirrorInset>` is that picture on a mirror-shaped plane in the drive's
 *    Hud, turned the way a mirror turns things.
 */
import { PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { dirOf } from "@workspace/board-core/geometry";
import * as React from "react";
import * as THREE from "three";

import { shown, view } from "~/lib/board/runtime";

/** The mirror's picture, pixels: small, it is a glance. */
export const MIRROR_PX = { width: 256, height: 96 } as const;
/** How long the mirror stays after the car stops backing up, seconds. */
const LINGER = 1.5;
/** The mirror's size on the screen, CSS pixels, and its gap under the top bar. */
const INSET = { width: 200, height: 75, top: 168 } as const;

/** Whether the mirror shows now: shared by the camera and the inset. */
const mirror = { on: false, left: 0, frame: 0 };

function showing(dt: number): boolean {
  const backing = view.reversing || view.backing > 0;
  mirror.left = backing ? LINGER : Math.max(0, mirror.left - dt);
  mirror.on = mirror.left > 0;
  return mirror.on;
}

export function MirrorCamera({
  target,
  enabled,
}: {
  target: THREE.WebGLRenderTarget;
  /** The tier allows it, and the learner is driving. */
  enabled: boolean;
}) {
  const lens = React.useRef<THREE.PerspectiveCamera>(null!);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  React.useEffect(() => {
    if (!enabled) mirror.on = false;
  }, [enabled]);
  useFrame((_, delta) => {
    if (!enabled || !showing(Math.min(delta, 0.1))) return;
    mirror.frame += 1;
    // Every second frame is plenty for a glance behind.
    if (mirror.frame % 2) return;
    const back = dirOf(shown.heading + Math.PI);
    const camera = lens.current;
    camera.position.set(shown.x + back.x * 2.6, 1.9, shown.z + back.z * 2.6);
    camera.lookAt(shown.x + back.x * 22, 0.2, shown.z + back.z * 22);
    // The sun's shadow picture from this frame is good enough here: it is
    // not drawn again for the mirror.
    const auto = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.shadowMap.autoUpdate = auto;
  }, -0.5);
  return (
    <PerspectiveCamera
      ref={lens}
      fov={52}
      aspect={MIRROR_PX.width / MIRROR_PX.height}
      near={0.5}
      far={400}
    />
  );
}

/** The mirror's outline: a long rounded shape, like a car's mirror. */
function mirrorShape(w: number, h: number): THREE.Shape {
  const r = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.absarc(-w / 2 + r, 0, r, Math.PI / 2, (Math.PI * 3) / 2, false);
  return shape;
}

/** Fits the picture across a shape's own size (a shape's UVs are its points). */
function fitted(shape: THREE.Shape, w: number, h: number) {
  const geometry = new THREE.ShapeGeometry(shape, 16);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i += 1) {
    // Turned left to right, as a mirror shows it.
    uv.setXY(i, 0.5 - position.getX(i) / w, position.getY(i) / h + 0.5);
  }
  uv.needsUpdate = true;
  return geometry;
}

export function MirrorInset({ target }: { target: THREE.WebGLRenderTarget }) {
  const size = useThree((s) => s.size);
  const group = React.useRef<THREE.Group>(null!);
  const shapes = React.useMemo(
    () => ({
      glass: fitted(
        mirrorShape(INSET.width, INSET.height),
        INSET.width,
        INSET.height,
      ),
      rim: new THREE.ShapeGeometry(
        mirrorShape(INSET.width + 8, INSET.height + 8),
        16,
      ),
    }),
    [],
  );
  React.useEffect(
    () => () => {
      shapes.glass.dispose();
      shapes.rim.dispose();
    },
    [shapes],
  );
  useFrame(() => {
    group.current.visible = mirror.on;
  }, -0.5);
  return (
    <group
      ref={group}
      visible={false}
      position={[0, size.height / 2 - INSET.top - INSET.height / 2, 0]}
    >
      <mesh geometry={shapes.rim} position-z={-1}>
        <meshBasicMaterial color="#17181b" />
      </mesh>
      <mesh geometry={shapes.glass}>
        <meshBasicMaterial
          // The picture belongs to the scene's render target.
          dispose={null}
          map={target.texture}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
