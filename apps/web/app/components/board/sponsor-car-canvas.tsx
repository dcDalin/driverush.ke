/**
 * A board car in a school's paint, on its own, for `/tools/sponsor` and the
 * car menu's pictures (`/tools/car-thumb`): turn it round by hand, or jump to
 * the board camera's own tilt from each side to see what a learner at the
 * table sees. Loaded lazily: all of three is in here.
 *
 * It is the board's own car (`<BoardCar>`), lit as the board lights it at
 * its best setting: the same room reflected (`<RoomLight>`), the same sun.
 */
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { RoomLight } from "@workspace/board-3d/room-light";
import { BoardCar } from "@workspace/board-3d/table/board-car";
import {
  type CarParts,
  steerWheels,
} from "@workspace/board-3d/table/car-parts";
import { BOARD_CARS, type BoardCarId } from "@workspace/board-core/cars";
import * as React from "react";
import * as THREE from "three";

import type { TopBoard } from "~/lib/board/school-catalog";

export type CarView = { heading: number; tilt: number; dist: number };

/** Where the camera looks: the middle of a car, a little off the ground. */
const AIM: [number, number, number] = [0, 0.7, 0];

/**
 * The wheels, turned the way the board turns them: each about its own axle
 * at walking pace, the front pair swung lock to lock. A wheel that is not
 * true on its axle shows here at once.
 */
function Wheels({
  parts,
  roll,
  steer,
  turned,
  lock,
}: {
  parts: React.RefObject<CarParts | null>;
  roll: boolean;
  steer: boolean;
  turned: number | null;
  lock: number | null;
}) {
  useFrame((state, dt) => {
    const car = parts.current;
    if (!car) return;
    if (turned != null) {
      for (const wheel of car.wheels) {
        wheel.rotation.x = (-turned * Math.PI) / 180;
      }
    } else if (roll) {
      for (const wheel of car.wheels) {
        const own: unknown = wheel.userData.radius;
        const radius = typeof own === "number" ? own : car.wheelRadius;
        wheel.rotation.x -= (1.4 * Math.min(dt, 0.05)) / radius;
      }
    }
    const swing =
      lock != null
        ? (lock * Math.PI) / 180
        : steer
          ? Math.sin(state.clock.elapsedTime * 1.2) * 0.45
          : 0;
    steerWheels(car, swing);
  }, -1);
  return null;
}

/** Where the camera stands for a view: round the car, up at a tilt. */
function standAt(view: CarView): [number, number, number] {
  const h = (view.heading * Math.PI) / 180;
  const t = (view.tilt * Math.PI) / 180;
  return [
    Math.sin(h) * Math.cos(t) * view.dist,
    AIM[1] + Math.sin(t) * view.dist,
    Math.cos(h) * Math.cos(t) * view.dist,
  ];
}

export default function SponsorCarCanvas({
  car = "saloon",
  wrapUrl,
  base,
  topBoard = null,
  view,
  roll = false,
  steer = false,
  turned = null,
  lock = null,
  bare = false,
  simple = false,
  spin = false,
  zoom = true,
  onShown,
  photo = false,
  children,
}: {
  car?: BoardCarId;
  wrapUrl: string | null;
  base: string;
  /** The school's roof board, if it has one. */
  topBoard?: TopBoard | null;
  view: CarView;
  /** Turn the wheels, to check them. */
  roll?: boolean;
  /** Swing the front wheels from lock to lock. */
  steer?: boolean;
  /** Hold every wheel turned this many degrees forward, for a still picture. */
  turned?: number | null;
  /** Hold the front wheels steered this many degrees. */
  lock?: number | null;
  /**
   * The car alone on a clear background, with no ground under it: for the
   * small pictures in the car menu (`/tools/car-thumb`).
   */
  bare?: boolean;
  /** As the board's lighter picture draws it: plain materials, no room. */
  simple?: boolean;
  /**
   * Turn round slowly by itself while nobody is dragging it (`/schools`):
   * stops at a touch, starts again a few seconds after it is let go.
   */
  spin?: boolean;
  /** Let the wheel and a pinch zoom. Off on a page that scrolls past it. */
  zoom?: boolean;
  /** The car is drawn in its final look (true), or its paint gave up (false). */
  onShown?: (painted: boolean) => void;
  /**
   * Keep each frame readable after it is drawn, so `children` can take a
   * picture of it (`toDataURL`): the fleet's car pictures.
   */
  photo?: boolean;
  /** More of the scene, inside the canvas. */
  children?: React.ReactNode;
}) {
  const parts = React.useRef<CarParts | null>(null);
  const [held, setHeld] = React.useState(false);
  const resume = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (resume.current) clearTimeout(resume.current);
    },
    [],
  );
  const roof = React.useMemo(
    () => (topBoard ? { spec: topBoard, src: topBoard.src } : null),
    [topBoard],
  );
  const src = (BOARD_CARS.find((one) => one.id === car) ?? BOARD_CARS[0]).src;
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{
        antialias: true,
        preserveDrawingBuffer: photo,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.8,
      }}
    >
      {/* The view: jumped to by the buttons, turned by hand after. */}
      <PerspectiveCamera
        key={`${view.heading}:${view.tilt}:${view.dist}`}
        makeDefault
        fov={35}
        position={standAt(view)}
      />
      <OrbitControls
        makeDefault
        target={AIM}
        enablePan={false}
        minDistance={4}
        maxDistance={20}
        enableZoom={zoom}
        autoRotate={spin && !held}
        autoRotateSpeed={1.6}
        onStart={() => {
          if (resume.current) clearTimeout(resume.current);
          setHeld(true);
        }}
        onEnd={() => {
          resume.current = setTimeout(() => setHeld(false), 3000);
        }}
      />
      {!bare && <color attach="background" args={["#4f4c47"]} />}
      {/* The board's own light at its best setting. */}
      {!simple && <RoomLight intensity={0.5} />}
      <hemisphereLight args={["#dfeaff", "#6a7a4a", 0.6]} />
      <directionalLight position={[6, 10, 4]} intensity={3.1} color="#fff0d6" />
      {!bare && (
        <mesh rotation-x={-Math.PI / 2} position-y={-0.001}>
          <planeGeometry args={[14, 14]} />
          <meshStandardMaterial color="#1b1c1f" roughness={0.95} />
        </mesh>
      )}
      <BoardCar
        key={car}
        model={src}
        base={base}
        wrap={wrapUrl}
        roof={roof}
        plate="KDR 254U"
        simple={simple}
        parts={parts}
        // Pictured on its own: no painted shadow under it.
        blob={false}
        onShown={onShown}
      />
      <Wheels
        parts={parts}
        roll={roll}
        steer={steer}
        turned={turned}
        lock={lock}
      />
      {children}
    </Canvas>
  );
}
