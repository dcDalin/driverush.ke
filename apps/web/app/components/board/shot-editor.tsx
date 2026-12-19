/**
 * The shot editor's 3D (`/tools/shots`, development and staff only): the
 * real table, a camera rig to place with drei `PivotControls` (the camera,
 * and the spot it looks at), drei's `GizmoHelper` and `GizmoViewcube` to
 * keep your bearings, and a preview that films through the rig with drei
 * `CameraControls` and `setLookAt` glides, as the board's own camera does.
 * Loaded lazily: all of three is in here.
 */
import {
  CameraControls,
  type CameraControlsImpl,
  GizmoHelper,
  GizmoViewcube,
  PivotControls,
} from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { RoomLight } from "@workspace/board-3d/room-light";
import { BoardCar } from "@workspace/board-3d/table/board-car";
import {
  BoardPaint,
  boardPaintShapes,
} from "@workspace/board-3d/table/board-paint";
import { Room } from "@workspace/board-3d/table/room";
import {
  CX,
  CZ,
  ROOM_COLOUR,
  SUN_OFFSET,
} from "@workspace/board-3d/table/shared";
import { TableTop } from "@workspace/board-3d/table/table-top";
import { BOARD_CARS } from "@workspace/board-core/cars";
import * as React from "react";
import * as THREE from "three";

import type { CameraPose, V3 } from "~/lib/board/director";

export type EditorCar = { x: number; z: number; heading: number };

const scratch = new THREE.Vector3();

/** A camera's look, drawn: a body and a lens pointing at its mark. */
function Rig({
  pose,
  onMove,
}: {
  pose: CameraPose;
  onMove: (pose: CameraPose) => void;
}) {
  const body = React.useRef<THREE.Group>(null!);
  const latest = React.useRef(pose);
  latest.current = pose;
  useFrame(() => {
    body.current.position.set(...pose.at);
    body.current.lookAt(...pose.aim);
  }, -1);
  const at = React.useMemo(
    () => new THREE.Matrix4().makeTranslation(...pose.at),
    [pose.at],
  );
  const aim = React.useMemo(
    () => new THREE.Matrix4().makeTranslation(...pose.aim),
    [pose.aim],
  );
  const toV3 = (matrix: THREE.Matrix4): V3 => {
    scratch.setFromMatrixPosition(matrix);
    return [scratch.x, scratch.y, scratch.z];
  };
  return (
    <>
      <PivotControls
        matrix={at}
        autoTransform={false}
        scale={6}
        fixed={false}
        depthTest={false}
        onDrag={(local) => onMove({ ...latest.current, at: toV3(local) })}
      />
      <PivotControls
        matrix={aim}
        autoTransform={false}
        scale={4}
        disableRotations
        depthTest={false}
        onDrag={(local) => onMove({ ...latest.current, aim: toV3(local) })}
      />
      <group ref={body}>
        <mesh>
          <boxGeometry args={[1.2, 0.8, 1.6]} />
          <meshStandardMaterial color="#2b2d33" />
        </mesh>
        {/* The lens, looking down -z (where lookAt points a group's -z). */}
        <mesh position-z={-1.1} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.35, 0.5, 0.6, 16]} />
          <meshStandardMaterial color="#f6c416" />
        </mesh>
      </group>
      <mesh position={pose.aim}>
        <sphereGeometry args={[0.6, 16, 12]} />
        <meshBasicMaterial color="#f6c416" />
      </mesh>
    </>
  );
}

/** Films through the rig while previewing: `setLookAt` glides to each pose. */
function Lens({ preview, pose }: { preview: boolean; pose: CameraPose }) {
  const controls = React.useRef<CameraControlsImpl>(null);
  React.useEffect(() => {
    if (!preview) return;
    void controls.current?.setLookAt(...pose.at, ...pose.aim, true);
  }, [preview, pose]);
  return <CameraControls ref={controls} makeDefault />;
}

export default function ShotEditorCanvas({
  pose,
  onMove,
  preview,
  car,
}: {
  /** Where the rig stands now (the scrubbed time's pose). */
  pose: CameraPose;
  onMove: (pose: CameraPose) => void;
  /** Look through the rig instead of round the table. */
  preview: boolean;
  /** Where the car stands, for shots that follow it. */
  car: EditorCar;
}) {
  const paint = React.useMemo(() => boardPaintShapes(), []);
  return (
    <Canvas
      camera={{ fov: 40, near: 1, far: 3000, position: [CX, 160, CZ + 200] }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.8,
      }}
      style={{ touchAction: "none" }}
    >
      <color attach="background" args={[ROOM_COLOUR]} />
      <hemisphereLight args={["#dfeaff", "#6a7a4a", 0.6]} />
      <directionalLight
        position={[CX + SUN_OFFSET.x, SUN_OFFSET.y, CZ + SUN_OFFSET.z]}
        intensity={3.1}
        color="#fff0d6"
      />
      <RoomLight intensity={0.5} />
      <TableTop
        tier="high"
        plain={paint ? null : { map: null }}
        engraved={null}
      />
      {paint && <BoardPaint paint={paint} shadows={false} anisotropy={8} />}
      <Room school={null} adBanner={null} small={false} />
      <group position={[car.x, 0, car.z]} rotation-y={-car.heading}>
        <BoardCar
          model={BOARD_CARS[0].src}
          base="#c8102e"
          plate="KDR 254U"
          simple={false}
        />
      </group>
      {!preview && <Rig pose={pose} onMove={onMove} />}
      <Lens preview={preview} pose={pose} />
      <GizmoHelper alignment="bottom-right" margin={[72, 72]}>
        <GizmoViewcube />
      </GizmoHelper>
    </Canvas>
  );
}
