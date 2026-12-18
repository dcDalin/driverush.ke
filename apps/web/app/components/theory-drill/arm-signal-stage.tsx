/**
 * An arm signal, live in 3D, for a theory-drill card: a real person (a
 * Microsoft Rocketbox avatar) whose arms are posed by `arm-signal-rig.ts`
 * and move on springs, seen from where the driver who must read the signal
 * sits. The officer is our own build (`npm run drill:people`); the marshal
 * and the driver are the lesson world's people; the driver's car is the
 * board's saloon with its glass left out (the window is open).
 *
 * This module pulls in three, R3F and drei, so it is only ever loaded
 * through `React.lazy` (`drill-show.tsx`), on the client.
 */
import { ContactShadows, PerspectiveCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { BOARD_CARS } from "@workspace/board-core/cars";
import * as React from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { fitOf } from "~/components/lesson/world3d/fit";
import { PEOPLE_FILES } from "~/components/lesson/world3d/world-assets.gen";
import type { DrillArm } from "~/data/theory-drill";
import { useAnyModel } from "~/lib/three/use-model";

import {
  DOWN_L,
  DOWN_R,
  SIGNAL_SCENES,
  type SignalScene,
} from "./arm-signal-poses";
import { ArmRig, type BodyPose } from "./arm-signal-rig";
import { DRILL_PEOPLE } from "./drill-people.gen";

const REST: BodyPose = { R: DOWN_R, L: DOWN_L };
/** How long the person stands at ease before giving the signal (s). */
const LEAD_IN = 0.45;
const POLE_LENGTH = 1.3;
/** How much of the pole sticks out below the hand (m). */
const POLE_BELOW = 0.32;
const SIGN_RADIUS = 0.24;
const SALOON = BOARD_CARS.find((c) => c.id === "saloon")!.src;

const V = new THREE.Vector3();
const DIR = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

/** Which way a T-posed Rocketbox model faces, as a turn about the vertical. */
function facingOf(model: THREE.Object3D): number {
  model.updateWorldMatrix(true, true);
  const r = model.getObjectByName("Bip01_R_UpperArm");
  const l = model.getObjectByName("Bip01_L_UpperArm");
  if (!r || !l) return 0;
  const right = r.getWorldPosition(new THREE.Vector3());
  right.sub(l.getWorldPosition(V)).setY(0).normalize();
  const forward = new THREE.Vector3().crossVectors(Y, right);
  return Math.atan2(forward.x, forward.z);
}

function Person({
  src,
  height,
  scene,
  position,
  onReady,
}: {
  src: string;
  height: number;
  scene: SignalScene;
  position: [number, number, number];
  onReady: () => void;
}) {
  const gltf = useAnyModel(src);
  const model = React.useMemo(() => {
    const copy = cloneSkinned(gltf.scene);
    copy.traverse((n) => {
      // A skinned body's box is its rest pose: an arm thrown up would be
      // culled at the edge of the frame.
      n.frustumCulled = false;
    });
    return copy;
  }, [gltf]);
  const fit = React.useMemo(() => fitOf(model, { height }), [model, height]);
  const turn = React.useMemo(
    () => scene.facing - facingOf(model),
    [model, scene.facing],
  );
  const rig = React.useRef<ArmRig | null>(null);
  const clock = React.useRef(0);
  const pole = React.useRef<THREE.Group>(null);
  const sign = React.useRef<THREE.Group>(null);

  React.useLayoutEffect(() => {
    const r = new ArmRig(model);
    r.setPose(REST);
    r.settle();
    r.step(0);
    rig.current = r;
    clock.current = 0;
    onReady();
  }, [model, onReady]);

  useFrame((_, delta) => {
    const r = rig.current;
    if (!r) return;
    clock.current += delta;
    const t = clock.current - LEAD_IN;
    r.setPose(t < 0 ? REST : scene.pose(t));
    r.step(delta);
    if (scene.pole && pole.current && sign.current) {
      r.handPosition("R", V);
      r.toWorld(scene.pole(Math.max(0, t)), DIR);
      pole.current.position.copy(V).addScaledVector(DIR, -POLE_BELOW);
      pole.current.quaternion.setFromUnitVectors(Y, DIR);
      sign.current.position
        .copy(V)
        .addScaledVector(DIR, POLE_LENGTH - POLE_BELOW);
    }
  });

  return (
    <>
      <group position={position}>
        <group rotation-y={turn}>
          <group scale={fit.scale}>
            <primitive object={model} position={fit.offset} />
          </group>
        </group>
      </group>
      {/* Placed in world space each frame, so outside the moved group. */}
      {scene.pole ? <StopSign pole={pole} sign={sign} /> : null}
    </>
  );
}

/** The crossing marshal's STOP sign: a pole, and a disc that faces the road. */
function StopSign({
  pole,
  sign,
}: {
  pole: React.RefObject<THREE.Group | null>;
  sign: React.RefObject<THREE.Group | null>;
}) {
  const face = React.useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#f4f4f2";
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 26;
    g.strokeStyle = "#c8102e";
    g.beginPath();
    g.arc(128, 128, 110, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#16181c";
    g.font = "bold 74px Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("STOP", 128, 134);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
  React.useEffect(() => () => face.dispose(), [face]);
  // The pole and sign are placed in world space each frame (the hand moves).
  return (
    <>
      <group ref={pole}>
        <mesh position={[0, POLE_LENGTH / 2, 0]}>
          <cylinderGeometry args={[0.018, 0.018, POLE_LENGTH, 10]} />
          <meshStandardMaterial
            color="#c9ccd1"
            metalness={0.6}
            roughness={0.4}
          />
        </mesh>
      </group>
      <group ref={sign}>
        <mesh>
          <circleGeometry args={[SIGN_RADIUS, 40]} />
          <meshStandardMaterial map={face} roughness={0.5} />
        </mesh>
        <mesh rotation-y={Math.PI}>
          <circleGeometry args={[SIGN_RADIUS, 40]} />
          <meshStandardMaterial color="#c9ccd1" />
        </mesh>
      </group>
    </>
  );
}

/** The board's saloon, glass out, facing away from the camera. */
function Car() {
  const gltf = useAnyModel(SALOON);
  const car = React.useMemo(() => {
    const copy = gltf.scene.clone(true);
    copy.traverse((n) => {
      if (/glass/i.test(n.name)) n.visible = false;
    });
    return copy;
  }, [gltf]);
  const fit = React.useMemo(() => fitOf(car, { length: 4.5 }), [car]);
  // Which way the car points, from its wheels: front middle minus back.
  const turn = React.useMemo(() => {
    car.updateWorldMatrix(true, true);
    const at = (n: string) =>
      car.getObjectByName(n)?.getWorldPosition(new THREE.Vector3()) ??
      new THREE.Vector3();
    const front = at("wheel_fl").add(at("wheel_fr"));
    const back = at("wheel_rl").add(at("wheel_rr"));
    const forward = front.sub(back).setY(0).normalize();
    // Face -z: away from the camera, so we drive behind it.
    return Math.PI - Math.atan2(forward.x, forward.z);
  }, [car]);
  return (
    <group rotation-y={turn}>
      <group scale={fit.scale}>
        <primitive object={car} position={fit.offset} />
      </group>
    </group>
  );
}

function Aim({ target }: { target: [number, number, number] }) {
  const camera = useThree((s) => s.camera);
  React.useLayoutEffect(() => {
    camera.lookAt(...target);
  }, [camera, target]);
  return null;
}

function Street({ scene }: { scene: SignalScene }) {
  return (
    <>
      <color attach="background" args={["#dde5ec"]} />
      <fog attach="fog" args={["#dde5ec", 12, 34]} />
      <hemisphereLight args={["#ffffff", "#6b6f75", 1.2]} />
      <directionalLight position={[3, 7, 5]} intensity={2.3} />
      {/* Tarmac, and a pale pavement across the back. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#565b62" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -6]}>
        <planeGeometry args={[60, 3]} />
        <meshStandardMaterial color="#a7a39a" roughness={1} />
      </mesh>
      {scene.who === "driver" ? (
        <mesh rotation-x={-Math.PI / 2} position={[-1.9, 0.006, 0]}>
          <planeGeometry args={[0.12, 30]} />
          <meshStandardMaterial color="#e9e6dc" roughness={0.9} />
        </mesh>
      ) : null}
      <ContactShadows
        position={[0, 0.01, 0]}
        scale={8}
        blur={2.4}
        opacity={0.45}
        far={3}
        frames={1}
      />
    </>
  );
}

function Signal({
  picture,
  onReady,
}: {
  picture: DrillArm;
  onReady: () => void;
}) {
  const scene = SIGNAL_SCENES[picture];
  return (
    <>
      <PerspectiveCamera
        makeDefault
        fov={28}
        position={scene.camera.position}
      />
      <Aim target={scene.camera.target} />
      <Street scene={scene} />
      {scene.who === "driver" ? (
        <>
          <Car />
          {/* Sat behind the wheel on the right: the legs are below the road. */}
          <Person
            src={PEOPLE_FILES.man.src}
            height={PEOPLE_FILES.man.height}
            scene={scene}
            position={[0.42, -0.37, 0.15]}
            onReady={onReady}
          />
        </>
      ) : (
        <Person
          src={
            scene.who === "officer"
              ? DRILL_PEOPLE.officer.src
              : PEOPLE_FILES["woman-2"].src
          }
          height={
            scene.who === "officer"
              ? DRILL_PEOPLE.officer.height
              : PEOPLE_FILES["woman-2"].height
          }
          scene={scene}
          // Side on at the kerb, she stands left of the road's middle.
          position={scene.facing === 0 ? [0, 0, 0] : [-0.6, 0, 0]}
          onReady={onReady}
        />
      )}
    </>
  );
}

export default function ArmSignalStage({
  picture,
  onReady,
}: {
  picture: DrillArm;
  onReady: () => void;
}) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: "low-power" }}
      className="size-full"
    >
      <React.Suspense fallback={null}>
        <Signal picture={picture} onReady={onReady} />
      </React.Suspense>
    </Canvas>
  );
}
