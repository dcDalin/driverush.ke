/**
 * `<TopBoard>`: the name board on a school car's roof: the yellow board
 * Kenyan driving school cars carry, standing across the car so it reads from
 * in front and from behind (`~/lib/board/school-catalog`). Where it stands
 * comes from the car's own file (`roof`, written by
 * `scripts/build-car-wrap.mjs`); the art is the school's `topboard.webp`.
 *
 * Its shapes are its own, freed with it; the art is the school's, shared
 * through the picture cache, and never freed here.
 */
import * as React from "react";
import * as THREE from "three";

import type { TopBoard as TopBoardSpec } from "~/lib/board/school-catalog";

/** How thick the board is, and how far its foot lifts it off the roof. */
const THICK = 0.035;
const LIFT = 0.07;

/** The board's outline: a rectangle with its corners cut, centred on x. */
function outline({ width, height, cut }: TopBoardSpec): THREE.Shape {
  const w = width / 2;
  const c = Math.min(cut, height / 2, w);
  const shape = new THREE.Shape();
  shape.moveTo(-w + c, 0);
  shape.lineTo(w - c, 0);
  shape.lineTo(w, c);
  shape.lineTo(w, height - c);
  shape.lineTo(w - c, height);
  shape.lineTo(-w + c, height);
  shape.lineTo(-w, height - c);
  shape.lineTo(-w, c);
  shape.closePath();
  return shape;
}

/** One face of the board, with the art across the whole of it. */
function face(spec: TopBoardSpec, shape: THREE.Shape): THREE.ShapeGeometry {
  const geometry = new THREE.ShapeGeometry(shape);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(
      i,
      position.getX(i) / spec.width + 0.5,
      position.getY(i) / spec.height,
    );
  }
  uv.needsUpdate = true;
  return geometry;
}

/** The bar and feet, the same on every board: shared. */
const FITTINGS = new THREE.MeshStandardMaterial({
  color: 0x1d1e21,
  roughness: 0.7,
});
const FOOT = new THREE.BoxGeometry(0.07, LIFT, 0.16);

export function TopBoard({
  spec,
  art,
  simple = false,
  at,
}: {
  spec: TopBoardSpec;
  art: THREE.Texture;
  /** No shadows from it, for phones that struggle. */
  simple?: boolean;
  /** Where on the roof it stands (the car's `roof`). */
  at: { y: number; z: number };
}) {
  const shapes = React.useMemo(() => {
    const shape = outline(spec);
    return {
      face: face(spec, shape),
      rim: new THREE.ExtrudeGeometry(shape, {
        depth: THICK,
        bevelEnabled: false,
      }),
      bar: new THREE.BoxGeometry(spec.width * 0.86, 0.035, 0.07),
    };
  }, [spec]);
  React.useEffect(
    () => () => {
      shapes.face.dispose();
      shapes.rim.dispose();
      shapes.bar.dispose();
    },
    [shapes],
  );
  const finish = React.useMemo(
    () => ({
      painted: new THREE.MeshStandardMaterial({
        map: art,
        roughness: 0.55,
        metalness: 0,
      }),
      frame: new THREE.MeshStandardMaterial({
        color: spec.edge,
        roughness: 0.6,
      }),
    }),
    [art, spec.edge],
  );
  React.useEffect(
    () => () => {
      // Its own materials only: the art stays in the cache.
      finish.painted.dispose();
      finish.frame.dispose();
    },
    [finish],
  );
  const cast = !simple;
  return (
    // Its shapes and materials are freed above, the art is the school's,
    // the fittings shared: nothing here is for R3F to free.
    <group position={[0, at.y, at.z]} name="top-board" dispose={null}>
      {/* The board's edge, between the faces: a little thinner than the gap
          between them, so it never covers one. */}
      <mesh
        geometry={shapes.rim}
        material={finish.frame}
        position={[0, LIFT, -THICK * 0.46]}
        scale={[0.998, 0.998, 0.92]}
        castShadow={cast}
      />
      {/* Two faces, back to back, so the name reads the right way from both
          ends. */}
      <mesh
        geometry={shapes.face}
        material={finish.painted}
        position={[0, LIFT, THICK / 2]}
        castShadow={cast}
      />
      <mesh
        geometry={shapes.face}
        material={finish.painted}
        position={[0, LIFT, -THICK / 2]}
        rotation-y={Math.PI}
        castShadow={cast}
      />
      {/* A bar across the roof, on two feet. */}
      <mesh
        geometry={shapes.bar}
        material={FITTINGS}
        position-y={LIFT - 0.018}
        castShadow={cast}
      />
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={FOOT}
          material={FITTINGS}
          position={[side * spec.width * 0.36, LIFT / 2 - 0.01, 0]}
          castShadow={cast}
        />
      ))}
    </group>
  );
}
