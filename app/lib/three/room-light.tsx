/**
 * The light a car's paint, chrome and glass reflect: a bright studio room,
 * drawn once into drei's `<Environment>` (rendered to a cube a single time,
 * then used as the scene's environment). It is three's `RoomEnvironment`,
 * written as JSX: the room's walls, six boxes that break up the
 * reflections, a ceiling light and six glowing panels.
 *
 * Without it every metal part comes out black. It replaces the hand-built
 * `PMREMGenerator` + `RoomEnvironment` the board, the sponsor tool and the
 * lesson scenes each made; nothing is fetched (unlike drei's presets, which
 * download a picture and so would break offline).
 */
import { Environment } from "@react-three/drei";
import * as THREE from "three";

/** One shared box and the room's surfaces, made once for every room. */
const BOX = new THREE.BoxGeometry();
BOX.deleteAttribute("uv");
const WALLS = new THREE.MeshStandardMaterial({ side: THREE.BackSide });
const SOLID = new THREE.MeshStandardMaterial();

type Panel = {
  position: [number, number, number];
  scale: [number, number, number];
  glow: number;
};

/** The boxes in the room: [position, y rotation, scale]. */
const BOXES: [[number, number, number], number, [number, number, number]][] = [
  [[-10.906, 2.009, 1.846], -0.195, [2.328, 7.905, 4.651]],
  [[-5.607, -0.754, -0.758], 0.994, [1.97, 1.534, 3.955]],
  [[6.167, 0.857, 7.803], 0.561, [3.927, 6.285, 3.687]],
  [[-2.017, 0.018, 6.124], 0.333, [2.002, 4.566, 2.064]],
  [[2.291, -0.756, -2.621], -0.286, [1.546, 1.552, 1.496]],
  [[-2.193, -0.369, -5.547], 0.516, [3.875, 3.487, 2.986]],
];

/** The glowing panels round the walls and on the ceiling. */
const PANELS: Panel[] = [
  { position: [-16.116, 14.37, 8.208], scale: [0.1, 2.428, 2.739], glow: 50 },
  { position: [-16.109, 18.021, -8.207], scale: [0.1, 2.425, 2.751], glow: 50 },
  { position: [14.904, 12.198, -1.832], scale: [0.15, 4.265, 6.331], glow: 17 },
  { position: [-0.462, 8.89, 14.52], scale: [4.38, 5.441, 0.088], glow: 43 },
  { position: [3.235, 11.486, -12.541], scale: [2.5, 2.0, 0.1], glow: 20 },
  { position: [0, 20, 0], scale: [1, 0.1, 1], glow: 100 },
];

function Room() {
  return (
    <group position-y={-3.5}>
      <pointLight
        position={[0.418, 16.199, 0.3]}
        intensity={900}
        distance={28}
        decay={2}
      />
      <mesh
        geometry={BOX}
        material={WALLS}
        position={[-0.757, 13.219, 0.717]}
        scale={[31.713, 28.305, 28.591]}
        dispose={null}
      />
      {BOXES.map(([position, turn, scale], i) => (
        <mesh
          key={i}
          geometry={BOX}
          material={SOLID}
          position={position}
          rotation-y={turn}
          scale={scale}
          dispose={null}
        />
      ))}
      {PANELS.map((panel, i) => (
        <mesh
          key={`p${i}`}
          geometry={BOX}
          position={panel.position}
          scale={panel.scale}
          dispose={null}
        >
          <meshLambertMaterial
            color="#000000"
            emissive="#ffffff"
            emissiveIntensity={panel.glow}
          />
        </mesh>
      ))}
    </group>
  );
}

export function RoomLight({
  intensity = 0.5,
  resolution = 128,
}: {
  /** How strongly the room lights the scene (`scene.environmentIntensity`). */
  intensity?: number;
  /** The cube's size: 128 is plenty for blurred reflections on a phone. */
  resolution?: number;
}) {
  return (
    <Environment
      frames={1}
      resolution={resolution}
      environmentIntensity={intensity}
    >
      <Room />
    </Environment>
  );
}
