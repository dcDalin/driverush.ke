/**
 * The parts of chapter 5's cabin the source model has no copy of, drawn in
 * code with the model's own materials (docs/3d.md, Cabin): a manual car's
 * gear lever, whose leather boot covers the CVT's lettered gate, and its
 * clutch pedal, a narrower copy of the brake hung left of it. With a manual
 * gearbox they show and the CVT's selector hides; with an automatic, the
 * other way round.
 *
 * Positions come from the cabin file: `anchor_gate` (the gate plate's
 * middle, on top, `extras.gate` its width and depth) and `anchor_clutch`.
 */
import { Clone } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { type Gear, leverAt } from "~/lib/lesson/cabin/controls";

/** How far the lever leans into a gear, and the clutch goes down (radians). */
const LEAN = { across: 0.17, along: 0.24 };
const CLUTCH_TRAVEL = 0.3;
const SNAP = 16;

export type Gearbox = "manual" | "automatic";

type Vec = [number, number, number];

/** The H pattern printed on the knob: five forward gears and reverse. */
const PATTERN = [
  ["1", "3", "5"],
  ["2", "4", "R"],
] as const;

const positionOf = (scene: THREE.Object3D, name: string): Vec | null => {
  const node = scene.getObjectByName(name);
  return node ? [node.position.x, node.position.y, node.position.z] : null;
};

/** The manual's lever and clutch, for a cabin scene (`useAnyModel`). */
export function ManualParts({
  scene,
  materials,
  gear = "N",
  clutch: clutchDown = false,
}: {
  scene: THREE.Object3D;
  materials: Record<string, THREE.Material>;
  /** The gear the lever stands in, and whether the clutch is held down. */
  gear?: Gear;
  clutch?: boolean;
}) {
  const gate = positionOf(scene, "anchor_gate");
  const clutch = positionOf(scene, "anchor_clutch");
  const brake = scene.getObjectByName("pedal_brake");
  const size = (scene.children[0]?.userData.gate ?? [0.12, 0.18]) as [
    number,
    number,
  ];
  const leather = materials.leather ?? materials.dark_plastic_grainy;
  const chrome = materials.main_paint;
  const plastic = materials.dark_plastic_grainy;
  return (
    <>
      {gate && (
        <group position={gate}>
          <GearLever
            gear={gear}
            width={size[0]}
            depth={size[1]}
            leather={leather}
            chrome={chrome}
            plastic={plastic}
          />
        </group>
      )}
      {clutch && brake && (
        // The brake's own pedal, hinge and all, a little narrower: a CVT's
        // brake pad is wide enough for either foot; a manual's is not.
        <ClutchPedal brake={brake} at={clutch} down={clutchDown} />
      )}
    </>
  );
}

/** The clutch: the brake's own pedal, narrower, turning about its hinge. */
function ClutchPedal({
  brake,
  at,
  down,
}: {
  brake: THREE.Object3D;
  at: [number, number, number];
  down: boolean;
}) {
  const hinge = React.useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const g = hinge.current;
    if (!g) return;
    g.rotation.x = THREE.MathUtils.damp(
      g.rotation.x,
      down ? CLUTCH_TRAVEL : 0,
      SNAP,
      delta,
    );
  });
  return (
    <group position={at}>
      <group ref={hinge}>
        <Clone object={brake} position={[0, 0, 0]} scale={[0.6, 1, 1]} />
      </group>
    </group>
  );
}

function GearLever({
  gear,
  width,
  depth,
  leather,
  chrome,
  plastic,
}: {
  gear: Gear;
  width: number;
  depth: number;
  leather?: THREE.Material;
  chrome?: THREE.Material;
  plastic?: THREE.Material;
}) {
  const boot = 0.07;
  const shaft = 0.08;
  const knob = 0.024;
  const pattern = usePatternTexture();
  // The lever leans from its foot inside the boot into the gear's place
  // in the H: across the car for the plane, forward or back for the gear.
  const lever = React.useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    const g = lever.current;
    if (!g) return;
    const { across, along } = leverAt(gear);
    g.rotation.z = THREE.MathUtils.damp(
      g.rotation.z,
      -across * LEAN.across,
      SNAP,
      delta,
    );
    g.rotation.x = THREE.MathUtils.damp(
      g.rotation.x,
      along * LEAN.along,
      SNAP,
      delta,
    );
  });
  return (
    <group>
      {/* The boot: wide enough to cover the gate, gathered at the top. */}
      <mesh
        material={leather}
        position={[0, boot / 2, 0]}
        scale={[width * 0.56, boot, depth * 0.56]}
      >
        <cylinderGeometry args={[0.18, 1, 1, 28, 4]} />
      </mesh>
      <group ref={lever}>
        <mesh material={chrome} position={[0, boot, 0]}>
          <torusGeometry args={[0.014, 0.003, 8, 24]} />
        </mesh>
        <mesh material={plastic} position={[0, boot + shaft / 2, 0]}>
          <cylinderGeometry args={[0.007, 0.009, shaft, 12]} />
        </mesh>
        {/* The knob, and the pattern printed on its top. */}
        <group position={[0, boot + shaft + knob * 0.6, 0]}>
          <mesh material={plastic} scale={[1, 0.85, 1.1]}>
            <sphereGeometry args={[knob, 24, 16]} />
          </mesh>
          <mesh position={[0, knob * 0.86, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[knob * 0.72, 32]} />
            <meshStandardMaterial
              map={pattern}
              transparent
              roughness={0.5}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** The gear pattern, white on the knob's black, drawn once. */
function usePatternTexture() {
  const texture = React.useMemo(() => {
    if (typeof document === "undefined") return null;
    const S = 256;
    const canvas = document.createElement("canvas");
    canvas.width = S;
    canvas.height = S;
    const g = canvas.getContext("2d");
    if (!g) return null;
    g.fillStyle = "#111";
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
    g.fill();
    const cols = [S * 0.27, S * 0.5, S * 0.73];
    const rows = [S * 0.24, S * 0.76];
    g.strokeStyle = "#e8e8e8";
    g.lineWidth = S * 0.025;
    g.lineCap = "round";
    g.beginPath();
    for (const x of cols) {
      g.moveTo(x, S * 0.34);
      g.lineTo(x, S * 0.66);
    }
    g.moveTo(cols[0]!, S / 2);
    g.lineTo(cols[2]!, S / 2);
    g.stroke();
    g.fillStyle = "#f2f2f2";
    g.font = `700 ${S * 0.17}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    PATTERN.forEach((row, r) =>
      row.forEach((label, c) => g.fillText(label, cols[c]!, rows[r]!)),
    );
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
  React.useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}
