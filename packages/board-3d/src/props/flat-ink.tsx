/**
 * Something drawn on the board (a stroke, an arrowhead, a ring): a flat
 * shape lying on the board's paint, given as its outline in board metres
 * (x east, z south). Drawn after the paint and never hidden by it, so it
 * reads as marker on the board.
 */
import * as React from "react";
import * as THREE from "three";

/** Just above the paint (`board-paint.tsx`), under the cars. */
const LIFT = 0.07;

export function FlatInk({
  outlines,
  colour,
  opacity = 0.92,
}: {
  /** One or more closed outlines, each a list of [x, z]. */
  outlines: readonly (readonly (readonly [number, number])[])[];
  colour: string;
  opacity?: number;
}) {
  const geometry = React.useMemo(() => {
    const shapes = outlines
      .filter((outline) => outline.length >= 3)
      .map(
        (outline) =>
          new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))),
      );
    return shapes.length ? new THREE.ShapeGeometry(shapes) : null;
  }, [outlines]);
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh
      geometry={geometry}
      rotation-x={-Math.PI / 2}
      position-y={LIFT}
      renderOrder={5}
    >
      <meshBasicMaterial
        color={colour}
        transparent
        opacity={opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-4}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
