/**
 * Your car, dragged across the ground in 3D to where you would put it
 * (owner, 2026-12-04: "where would you put it" is answered by dragging, as
 * the warning triangle is): drei's `DragControls` on the ground's plane
 * (`axisLock="y"`, the height held by `dragLimits`), kept inside the scene.
 * The car itself is drawn by the scene where the block says it stands; this
 * is the handle over it, an unseen box the finger takes hold of. Let go,
 * and the block decides where it landed (`placeAt`).
 */
import { DragControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

export type { Place } from "./places";

const dragged = new THREE.Vector3();

export function DragCar({
  metre,
  at,
  heading,
  length = 4.2,
  breadth = 2,
  bounds,
  onMove,
  onDrop,
}: {
  /** Scene units in a metre. */
  metre: number;
  /** Where the car's middle stands now (scene units). */
  at: { x: number; y: number };
  /** Its heading on the flat (degrees, 0 heads right). */
  heading: number;
  /** The handle's size (m): a car's, a little generous for a thumb. */
  length?: number;
  breadth?: number;
  /** How far it may go (scene units). */
  bounds: { x0: number; x1: number; y0: number; y1: number };
  /** Dragged to here (scene units). */
  onMove: (at: { x: number; y: number }) => void;
  /** Let go here (scene units). */
  onDrop: (at: { x: number; y: number }) => void;
}) {
  const from = React.useRef(at);
  const last = React.useRef(at);
  const holding = React.useRef(false);
  // While held, the drag is measured from where it began (the car moves
  // under the finger, the limits do not).
  if (!holding.current) from.current = at;
  const x = at.x / metre;
  const z = at.y / metre;
  const ox = from.current.x / metre;
  const oz = from.current.y / metre;
  // The finger's travel from where the drag began, in metres on the ground.
  const limits: [[number, number], [number, number], [number, number]] = [
    [bounds.x0 / metre - ox, bounds.x1 / metre - ox],
    [0, 0],
    [bounds.y0 / metre - oz, bounds.y1 / metre - oz],
  ];
  const gl = useThree((s) => s.gl);
  const grab = () => {
    gl.domElement.style.cursor = "grab";
  };
  const leave = () => {
    gl.domElement.style.cursor = "";
  };
  return (
    <DragControls
      axisLock="y"
      autoTransform={false}
      dragLimits={limits}
      onDragStart={() => {
        holding.current = true;
        from.current = at;
        last.current = at;
      }}
      onDrag={(local) => {
        dragged.setFromMatrixPosition(local);
        const next = {
          x: from.current.x + dragged.x * metre,
          y: from.current.y + dragged.z * metre,
        };
        last.current = next;
        onMove(next);
      }}
      onDragEnd={() => {
        holding.current = false;
        onDrop(last.current);
      }}
    >
      <mesh
        name="drag-car"
        position={[x, 0.8, z]}
        rotation-y={(-heading * Math.PI) / 180}
        onPointerOver={grab}
        onPointerOut={leave}
      >
        <boxGeometry args={[length, 1.6, breadth]} />
        {/* Unseen, but the finger finds it. */}
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </DragControls>
  );
}
