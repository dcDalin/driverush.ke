/**
 * What the table shows over its paint, as JSX:
 *  - `<Ribbons>`: routes painted on it (`stage.ts` lines), flat strips just
 *    above the paint with chevrons along them pointing the way;
 *  - `<GoalPlane>`: the green box a task ends in, and `<FinishFence>`, a low
 *    wall of light round it so it stands up off the table and shows from
 *    the far end of it (no top and no floor);
 *  - `<Glow>`: a part of the board lit up;
 *  - `<HoldStrip>`: the lane lane assist is holding, lit ahead of the car.
 *
 * Their pulses are set from the scene's frame through the refs they hand
 * back, so nothing here re-renders while it glows.
 */
import {
  fadeTexture,
  paintTexture,
  sharedPicture,
} from "@workspace/board-3d/table/shared";
import { COLORS } from "@workspace/board-core/full-board";
import * as React from "react";
import * as THREE from "three";

import type { StageLine } from "~/lib/board/stage";

/** How far apart the chevrons are, in metres. */
const CHEVRON_EVERY = 3.4;
/** Above the board's paint, below the cars. */
const RIBBON_Y = 0.07;
/** How high the light round the finish stands, in metres. */
export const FENCE_H = 4.2;
/** The strip of light on the lane that lane assist is holding, metres. */
const HOLD_W = 3;
const HOLD_L = 9;

/** One chevron on a paler ground. The strip's colour tints both. */
export function chevronTexture(): THREE.Texture {
  const texture = paintTexture(64, 64, (ctx) => {
    ctx.fillStyle = "#cfcfcf";
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(18, 12);
    ctx.lineTo(42, 32);
    ctx.lineTo(18, 52);
    ctx.stroke();
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** A line of points as a flat strip, its chevrons running along it. */
export function ribbonGeometry(line: StageLine): THREE.BufferGeometry {
  const half = (line.width ?? 2) / 2;
  const count = line.points.length;
  const positions = new Float32Array(count * 6);
  const uvs = new Float32Array(count * 4);
  const indices: number[] = [];
  let along = 0;
  for (let i = 0; i < count; i += 1) {
    const p = line.points[i]!;
    const before = line.points[Math.max(0, i - 1)]!;
    const after = line.points[Math.min(count - 1, i + 1)]!;
    if (i > 0) along += Math.hypot(p.x - before.x, p.z - before.z);
    const tx = after.x - before.x;
    const tz = after.z - before.z;
    const length = Math.hypot(tx, tz) || 1;
    // to the left of the way the line runs
    const nx = tz / length;
    const nz = -tx / length;
    positions.set(
      [
        p.x + nx * half,
        RIBBON_Y,
        p.z + nz * half,
        p.x - nx * half,
        RIBBON_Y,
        p.z - nz * half,
      ],
      i * 6,
    );
    uvs.set([along / CHEVRON_EVERY, 0, along / CHEVRON_EVERY, 1], i * 4);
    if (i < count - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function Ribbon({ line, map }: { line: StageLine; map: THREE.Texture }) {
  const geometry = React.useMemo(() => ribbonGeometry(line), [line]);
  return (
    <mesh geometry={geometry} renderOrder={2}>
      <meshBasicMaterial
        // The chevrons are shared by every ribbon on the table.
        dispose={null}
        map={map}
        color={line.color}
        transparent
        opacity={line.opacity ?? 0.95}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

export function Ribbons({
  lines,
  chevrons,
}: {
  lines: readonly StageLine[];
  chevrons: THREE.Texture;
}) {
  return (
    <>
      {lines
        .filter((line) => line.points.length > 1)
        .map((line) => (
          <Ribbon key={line.id} line={line} map={chevrons} />
        ))}
    </>
  );
}

export type Goal = { x: number; z: number; w: number; h: number };

export const GoalPlane = React.forwardRef<
  THREE.MeshBasicMaterial,
  { goal: Goal }
>(function GoalPlane({ goal }, material) {
  return (
    <mesh position={[goal.x, 0.05, goal.z]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[goal.w, goal.h]} />
      <meshBasicMaterial
        ref={material}
        color={COLORS.goal}
        transparent
        opacity={0.4}
        depthWrite={false}
      />
    </mesh>
  );
});

/** The fence's sides: lit on four faces, none on top or underneath. */
const NONE = new THREE.MeshBasicMaterial({ visible: false });

export const FinishFence = React.forwardRef<
  THREE.MeshBasicMaterial,
  { goal: Goal }
>(function FinishFence({ goal }, ref) {
  const light = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: COLORS.goal,
        alphaMap: sharedPicture("fence-fade", fadeTexture),
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  );
  React.useImperativeHandle(ref, () => light, [light]);
  // Its own light goes with it; the fade picture is shared.
  React.useEffect(() => () => light.dispose(), [light]);
  const faces = React.useMemo(
    () => [light, light, NONE, NONE, light, light],
    [light],
  );
  return (
    <mesh
      position={[goal.x, FENCE_H / 2 + 0.05, goal.z]}
      material={faces}
      renderOrder={2}
      dispose={null}
    >
      <boxGeometry args={[goal.w, FENCE_H, goal.h]} />
    </mesh>
  );
});

export const Glow = React.forwardRef<
  THREE.MeshBasicMaterial,
  { box: { x0: number; x1: number; z0: number; z1: number } }
>(function Glow({ box }, material) {
  return (
    <mesh
      position={[(box.x0 + box.x1) / 2, 0.06, (box.z0 + box.z1) / 2]}
      rotation-x={-Math.PI / 2}
      renderOrder={1}
    >
      <planeGeometry args={[box.x1 - box.x0, box.z1 - box.z0]} />
      <meshBasicMaterial
        ref={material}
        // --game-gold-hover (app.css): three.js takes a colour, not a token
        color="#ffd84d"
        transparent
        opacity={0.34}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
});

export const HoldStrip = React.forwardRef<
  THREE.Group,
  { material: React.Ref<THREE.MeshBasicMaterial> }
>(function HoldStrip({ material }, group) {
  return (
    <group ref={group} visible={false}>
      <mesh rotation-x={-Math.PI / 2} renderOrder={1}>
        <planeGeometry args={[HOLD_W, HOLD_L]} />
        <meshBasicMaterial
          ref={material}
          color="#ffffff"
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
});
