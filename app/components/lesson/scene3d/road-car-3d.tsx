/**
 * The course road's car in 3D (`road/theory-road.tsx`): the Model Town
 * Board's own saloon in the visiting school's livery and roof board, worn
 * as the board wears them, drawn in a small window that rides over the
 * road's drawing with the car. Its wheels roll by the distance it drives,
 * the front pair steers through each bend, the nose dips as it brakes into
 * a stop. The road's drawing keeps its own picture of the car underneath,
 * shown until this is ready and on a phone with no 3D.
 *
 * The camera is the road's (`iso.ts`, turned 0): the window is centred on
 * where the car stands, so the car is always in its middle.
 */
import { Canvas, useLoader, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

import {
  loadPicture,
  loadWrap,
  wearWrap,
} from "~/components/board/board-sponsor";
import { carFromGltf } from "~/components/board/car-glb";
import type { CarModel } from "~/components/board/car-model";
import { wearTopBoard } from "~/components/board/top-board";
import { carPoses } from "~/components/lesson/road/livery-car";
import { BOARD_CARS } from "~/lib/board/cars";
import { CAR_COLORS } from "~/lib/board/full-board";
import type { Sponsor } from "~/lib/board/school-catalog";
import { camera as isoCamera } from "~/lib/lesson/iso";
import { type Pose, ROAD } from "~/lib/lesson/road";
import { SturdyGLTFLoader } from "~/lib/sturdy-loaders";

import { rollWheels } from "./things";

const DEG = Math.PI / 180;
/** The window, in road units: room for the car and its shadow. */
const SPAN = 84;
/** The road's car is 46 units long; the saloon is 3.94 m. */
const UNITS_PER_METRE = 46 / 3.94;

export default function RoadCar3D({
  carRef,
  frameRef,
  sponsor,
  roadHeight,
  onLive,
}: {
  carRef: React.RefObject<SVGGElement | null>;
  frameRef: React.RefObject<HTMLElement | null>;
  sponsor: Sponsor | null;
  roadHeight: number;
  onLive: (live: boolean) => void;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => () => onLive(false), [onLive]);
  return (
    <div
      ref={box}
      aria-hidden
      className="pointer-events-none absolute top-0 left-0"
      style={{
        width: `${(SPAN / ROAD.width) * 100}%`,
        aspectRatio: "1",
        willChange: "transform",
      }}
    >
      <Canvas
        orthographic
        frameloop="demand"
        camera={{ manual: true, near: 1, far: 4000 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.82;
        }}
      >
        <React.Suspense fallback={null}>
          <Car
            carRef={carRef}
            frameRef={frameRef}
            box={box}
            sponsor={sponsor}
            roadHeight={roadHeight}
            onLive={onLive}
          />
        </React.Suspense>
      </Canvas>
    </div>
  );
}

function Car({
  carRef,
  frameRef,
  box,
  sponsor,
  roadHeight,
  onLive,
}: {
  carRef: React.RefObject<SVGGElement | null>;
  frameRef: React.RefObject<HTMLElement | null>;
  box: React.RefObject<HTMLDivElement | null>;
  sponsor: Sponsor | null;
  roadHeight: number;
  onLive: (live: boolean) => void;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const invalidate = useThree((s) => s.invalidate);
  const saloon = BOARD_CARS.find((c) => c.id === "saloon") ?? BOARD_CARS[0];
  const gltf = useLoader(SturdyGLTFLoader, saloon.src, (loader) => {
    (loader as SturdyGLTFLoader).setMeshoptDecoder(MeshoptDecoder);
  });
  const base = sponsor?.livery?.base ?? CAR_COLORS.player;

  const holder = React.useMemo(() => {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const model = carFromGltf(gltf.scene, {
      paint: new THREE.Color(base).getHex(),
    });
    body.add(model);
    group.add(body);
    // A soft patch of shade under it, turning with it.
    const shade = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 32),
      new THREE.MeshBasicMaterial({
        color: "#000",
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    shade.rotation.x = -Math.PI / 2;
    shade.scale.set(2.2, 4.4, 1);
    shade.position.y = 0.02;
    group.add(shade);
    group.scale.setScalar(UNITS_PER_METRE);
    group.userData = { model, body };
    return group;
  }, [gltf, base]);

  // The school's wrap and roof board, as the board puts them on.
  const wrapUrl = sponsor?.livery?.cars.saloon?.hi ?? null;
  React.useEffect(() => {
    if (!wrapUrl) return;
    let alive = true;
    let texture: THREE.Texture | null = null;
    void loadWrap(wrapUrl, 8).then((loaded) => {
      if (!alive) return loaded.dispose();
      texture = loaded;
      wearWrap(holder, loaded, base);
      invalidate();
    });
    return () => {
      alive = false;
      wearWrap(holder, null, base);
      texture?.dispose();
    };
  }, [holder, wrapUrl, base, invalidate]);
  const board = sponsor?.topBoard ?? null;
  React.useEffect(() => {
    if (!board) return;
    let alive = true;
    let texture: THREE.Texture | null = null;
    void loadPicture(board.src, 8).then((loaded) => {
      if (!alive) return loaded.dispose();
      texture = loaded;
      wearTopBoard(holder, board, loaded);
      invalidate();
    });
    return () => {
      alive = false;
      wearTopBoard(holder, null, null);
      texture?.dispose();
    };
  }, [holder, board, invalidate]);

  // The board's light and the room its paint reflects.
  React.useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = pmrem.fromScene(new RoomEnvironment(), 0.035);
    scene.environment = room.texture;
    scene.environmentIntensity = 0.5;
    return () => {
      scene.environment = null;
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  // The road's camera, centred on the car.
  React.useLayoutEffect(() => {
    const cam = isoCamera(0);
    const right = new THREE.Vector3(cam.a, 0, cam.c);
    const up = new THREE.Vector3(-cam.b, cam.rise, -cam.d);
    const back = new THREE.Vector3().crossVectors(right, up);
    camera.position.copy(back).multiplyScalar(1500);
    camera.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(right, up, back),
    );
    camera.left = -SPAN / 2;
    camera.right = SPAN / 2;
    camera.top = SPAN / 2 - 6;
    camera.bottom = -SPAN / 2 - 6;
    camera.near = 1;
    camera.far = 4000;
    camera.updateProjectionMatrix();
  }, [camera]);

  // Each frame of the page: where the road's car is, and how it moves.
  React.useEffect(() => {
    let frame = 0;
    let last: Pose | null = null;
    let speed = 0;
    let accel = 0;
    let steer = 0;
    let pitch = 0;
    let then = performance.now();
    let told = false;
    const { model, body } = holder.userData as {
      model: CarModel;
      body: THREE.Group;
    };
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.max(1 / 240, Math.min(0.1, (now - then) / 1000));
      then = now;
      const group = carRef.current;
      const frameEl = frameRef.current;
      const pose = group ? carPoses.get(group) : undefined;
      if (!pose || !frameEl || !box.current) return;
      // The window rides with the car over the road's drawing.
      const width = frameEl.clientWidth;
      const unit = width / ROAD.width;
      const height = frameEl.clientHeight;
      const px = pose.x * unit - (SPAN * unit) / 2;
      const py = (pose.y / roadHeight) * height - (SPAN * unit) / 2;
      box.current.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      const heading = (90 + pose.angle) * DEG;
      holder.rotation.y = -(heading / DEG + 90) * DEG;
      if (last) {
        const moved = Math.hypot(pose.x - last.x, pose.y - last.y);
        const metres = moved / UNITS_PER_METRE;
        const v = metres / dt;
        accel += ((v - speed) / dt - accel) * (1 - Math.exp(-dt * 6));
        speed += (v - speed) * (1 - Math.exp(-dt * 10));
        rollWheels(model, metres);
        const turn = ((pose.angle - last.angle) * DEG) / dt;
        const want =
          speed > 0.3
            ? Math.max(-0.45, Math.min(0.45, Math.atan((2.6 * turn) / speed)))
            : steer * 0.9;
        steer += (want - steer) * (1 - Math.exp(-dt * 12));
        for (const hub of model.userData.steering) hub.rotation.y = -steer;
        const p = Math.max(-0.03, Math.min(0.025, accel * 0.0035));
        pitch += (p - pitch) * (1 - Math.exp(-dt * 8));
        body.rotation.x = pitch;
        model.userData.tail.emissiveIntensity =
          accel < -1.2 && speed > 0.3 ? 2.6 : 0.5;
        if (
          moved > 0.001 ||
          Math.abs(steer) > 0.002 ||
          Math.abs(pitch) > 0.001
        ) {
          invalidate();
        }
      } else {
        invalidate();
      }
      last = pose;
      if (!told) {
        told = true;
        requestAnimationFrame(() => onLive(true));
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [holder, carRef, frameRef, box, roadHeight, invalidate, onLive]);

  return (
    <>
      <hemisphereLight args={["#dfeaff", "#6a7a4a", 0.7]} />
      <directionalLight
        position={[-150, 210, 120]}
        intensity={3}
        color="#fff0d6"
      />
      <primitive object={holder} />
    </>
  );
}
