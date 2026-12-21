/**
 * What the board reflects.
 *
 *  - High tier: the studio light the board was made under, as before
 *    (`<RoomLight>`, three's `RoomEnvironment` in JSX, at the old 0.5): the
 *    table, its brass plate and varnished rim keep their look. And the
 *    classroom itself for the cars' paint: a drei `<CubeCamera>` at the
 *    table's middle draws the room and the table once (`frames={1}`, 256
 *    pixels a side, so the paint mirrors crisp windows, not blobs), after
 *    the board is ready and again whenever the school changes (its
 *    banners, posters and paint are in the picture), handed to the cars
 *    (`onRoom`, `CarReflection`), so they shine with the room they stand in.
 *    (As the whole scene's light the room was darker than the studio: the
 *    plate went brown and the table dull.)
 *  - The lighter picture: none, as before. Its materials are made for no
 *    reflections (`plainOf` in `board-car.tsx`), and a reflected room costs
 *    a normal phone five more textures and a lookup in every pixel of paint.
 */
import { CubeCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { RoomLight } from "../room-light";
import { CX, CZ } from "./shared";

/**
 * The cube the camera drew, for the cars' paint: blurred for rough paint
 * once (three's PMREM, the same step `scene.environment` would take
 * every time it changes), and the blurring's own workspace freed straight
 * after, as the board's old `RoomEnvironment` was. Left to three, the
 * workspace stays for the page: seven textures where two will do.
 */
function Blurred({
  texture,
  onRoom,
}: {
  texture: THREE.Texture;
  onRoom: (room: THREE.Texture | null) => void;
}) {
  const gl = useThree((s) => s.gl);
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
    const before = made.current;
    made.current = blurred;
    onRoom(blurred.texture);
    before?.dispose();
    invalidate();
  });
  React.useEffect(
    () => () => {
      onRoom(null);
      made.current?.dispose();
      made.current = null;
    },
    [onRoom],
  );
  return null;
}

export function Reflections({
  high,
  take,
  onRoom,
}: {
  high: boolean;
  /** Changes when the room should be photographed again (a new school). */
  take: string;
  /** The classroom for the cars' paint, or null (a stable function). */
  onRoom: (room: THREE.Texture | null) => void;
}) {
  if (!high) return null;
  return (
    <>
      <RoomLight intensity={0.5} />
      <CubeCamera
        key={take}
        frames={1}
        resolution={256}
        near={1}
        far={1400}
        position={[CX, 8, CZ]}
      >
        {(texture) => <Blurred texture={texture} onRoom={onRoom} />}
      </CubeCamera>
    </>
  );
}
