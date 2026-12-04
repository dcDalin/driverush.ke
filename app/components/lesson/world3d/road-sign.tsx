/**
 * A road sign on its post, in 3D: a galvanised pole and the sign's face
 * drawn in the page onto a canvas (no download), its back plain grey
 * metal. Kenya's signs (Traffic Signs Rules): STOP is a red octagon with
 * a white border and white letters; GIVE WAY a white inverted triangle
 * with a red border.
 */
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";

import { markStill } from "./overlap-watch";

export type RoadSignKind = "stop" | "give-way";

const RED = "#c8102e";
const WHITE = "#f6f6f2";

/** The face, drawn once per kind (square canvas, transparent round it). */
function drawFace(kind: RoadSignKind): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const mid = size / 2;
  const path = (points: readonly (readonly [number, number])[]) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  if (kind === "stop") {
    const octagon = (r: number) =>
      Array.from({ length: 8 }, (_, i) => {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        return [mid + r * Math.cos(a), mid + r * Math.sin(a)] as const;
      });
    path(octagon(124));
    ctx.fillStyle = WHITE;
    ctx.fill();
    path(octagon(112));
    ctx.fillStyle = RED;
    ctx.fill();
    ctx.fillStyle = WHITE;
    ctx.font = "900 70px system-ui, -apple-system, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("STOP", mid, mid + 4, 200);
  } else {
    const top = 22;
    const bottom = 236;
    const half = 124;
    path([
      [mid - half, top],
      [mid + half, top],
      [mid, bottom],
    ]);
    ctx.fillStyle = RED;
    ctx.fill();
    path([
      [mid - half + 40, top + 23],
      [mid + half - 40, top + 23],
      [mid, bottom - 46],
    ]);
    ctx.fillStyle = WHITE;
    ctx.fill();
  }
  return c;
}

/** The face's outline, for the metal plate behind it (on the flat, -1 to 1). */
function plateShape(kind: RoadSignKind): THREE.Shape {
  const points =
    kind === "stop"
      ? Array.from({ length: 8 }, (_, i) => {
          const a = Math.PI / 8 + (i * Math.PI) / 4;
          return new THREE.Vector2(Math.cos(a), -Math.sin(a));
        })
      : [
          new THREE.Vector2(-1, 0.828),
          new THREE.Vector2(0, -0.844),
          new THREE.Vector2(1, 0.828),
        ];
  return new THREE.Shape(points.map((p) => p.multiplyScalar(0.97)));
}

/**
 * A sign at `position` (metres; its foot on the ground), its face toward
 * +z turned by `rotation` (radians about the vertical). `size` is the
 * face's width (m); the face's middle stands `height` metres up.
 */
export function RoadSign({
  kind,
  position,
  rotation = 0,
  size = 0.9,
  height = 2.3,
  tier,
}: {
  kind: RoadSignKind;
  position: [number, number, number];
  rotation?: number;
  size?: number;
  height?: number;
  tier: BoardTier;
}) {
  const made = React.useMemo(() => {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({
      color: "#a3a8ad",
      roughness: 0.45,
      metalness: 0.65,
    });
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.04, height, 10),
      steel,
    );
    pole.position.y = height / 2;
    const texture = new THREE.CanvasTexture(drawFace(kind));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshStandardMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.5,
        roughness: 0.55,
      }),
    );
    face.position.set(0, height, 0.06);
    const plate = new THREE.Mesh(
      new THREE.ShapeGeometry(plateShape(kind)),
      new THREE.MeshStandardMaterial({
        color: "#8d9298",
        roughness: 0.6,
        metalness: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    plate.scale.setScalar(size / 2);
    plate.position.set(0, height, 0.05);
    g.add(pole, plate, face);
    markStill(g, `${kind} sign`, { r: 0.08 });
    g.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) n.castShadow = tier === "high";
    });
    return { group: g, texture };
  }, [kind, size, height, tier]);
  React.useEffect(() => () => made.texture.dispose(), [made]);
  return (
    <primitive
      object={made.group}
      position={position}
      rotation={[0, rotation, 0]}
    />
  );
}
