/**
 * What the cars' paint, chrome and glass reflect.
 *
 *  - High tier: the classroom itself. A drei `<CubeCamera>` at the table's
 *    middle draws the room and the table once (`frames={1}`), after the
 *    board is ready and again whenever the school changes (its banners,
 *    posters and paint are in the picture), and that becomes the scene's
 *    environment. Cars reflect the room they stand in.
 *  - The lighter picture: none, as before. Its materials are made for no
 *    reflections (`plainOf` in `board-car.tsx`), and a reflected room costs
 *    a normal phone five more textures and a lookup in every pixel of paint.
 */
import { CubeCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { CX, CZ } from "./shared";

/**
 * The cube the camera drew, as the scene's environment: blurred for rough
 * paint once (three's PMREM, the same step `scene.environment` would take
 * every time it changes), and the blurring's own workspace freed straight
 * after, as the board's old `RoomEnvironment` was. Left to three, the
 * workspace stays for the page: seven textures where two will do.
 */
function AsEnvironment({
  texture,
  intensity,
}: {
  texture: THREE.Texture;
  intensity: number;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const made = React.useRef<THREE.WebGLRenderTarget | null>(null);
  const frames = React.useRef(0);
  // On the frame after the cube camera drew (its `frames={1}`).
  useFrame(() => {
    frames.current += 1;
    if (frames.current !== 2) return;
    // A cube render target's picture is a cube texture.
    if (!(texture instanceof THREE.CubeTexture)) return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const blurred = pmrem.fromCubemap(texture);
    pmrem.dispose();
    made.current?.dispose();
    made.current = blurred;
    scene.environment = blurred.texture;
    scene.environmentIntensity = intensity;
    invalidate();
  });
  React.useEffect(
    () => () => {
      const blurred = made.current;
      if (blurred && scene.environment === blurred.texture) {
        scene.environment = null;
      }
      blurred?.dispose();
      made.current = null;
    },
    [scene],
  );
  return null;
}

export function Reflections({
  high,
  take,
}: {
  high: boolean;
  /** Changes when the room should be photographed again (a new school). */
  take: string;
}) {
  if (!high) return null;
  return (
    <CubeCamera
      key={take}
      frames={1}
      resolution={128}
      near={1}
      far={1400}
      position={[CX, 8, CZ]}
    >
      {(texture) => <AsEnvironment texture={texture} intensity={0.5} />}
    </CubeCamera>
  );
}
