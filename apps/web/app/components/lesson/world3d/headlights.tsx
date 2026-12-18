/**
 * Lights at night, for the headlight block: your car's two headlamps as
 * real spotlights (dipped: aimed down at the road, cut off about 40 m on;
 * full: level, reaching about 100 m), their lenses glowing; a far car's
 * lamps as glows (no light of their own, so they cost nothing); and a
 * duka's bare bulb, warm over its front.
 *
 * Metres on the flat; your car heads +x.
 */
import { useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";

import { canvasTexture } from "./canvas-texture";

export type Beam = "dipped" | "full";

let glowTexture: THREE.Texture | null = null;
/** A soft round glow, drawn once. */
function glow() {
  if (glowTexture) return glowTexture;
  glowTexture = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,250,230,1)");
    g.addColorStop(0.25, "rgba(255,240,200,0.55)");
    g.addColorStop(1, "rgba(255,230,180,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

const glows = new Map<string, THREE.SpriteMaterial>();
/** A glow's material in a colour, shared by every glow of it. */
function glowMaterial(colour: string) {
  let m = glows.get(colour);
  if (!m) {
    m = new THREE.SpriteMaterial({
      map: glow(),
      color: colour,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    });
    glows.set(colour, m);
  }
  return m;
}

/** A lamp seen from afar: a bright point with a soft halo. */
export function Glow({
  position,
  size = 1.2,
  colour = "#fff4d6",
}: {
  position: [number, number, number];
  size?: number;
  colour?: string;
}) {
  return (
    <sprite
      position={position}
      scale={size}
      material={glowMaterial(colour)}
      dispose={null}
    />
  );
}

/** One headlamp: a spotlight from the nose, aimed at its own target. */
function Lamp({
  at,
  aim,
  full,
  reach,
}: {
  at: [number, number, number];
  aim: [number, number, number];
  full: boolean;
  reach: number;
}) {
  const light = React.useRef<THREE.SpotLight>(null!);
  const target = React.useRef<THREE.Object3D>(null!);
  const invalidate = useThree((s) => s.invalidate);
  React.useLayoutEffect(() => {
    light.current.target = target.current;
    target.current.updateMatrixWorld();
    invalidate();
  }, [aim, invalidate]);
  return (
    <>
      <spotLight
        ref={light}
        position={at}
        color="#fff3d8"
        angle={full ? 0.2 : 0.42}
        penumbra={full ? 0.55 : 0.7}
        // A lamp low over the road meets it at a grazing angle that thins
        // with distance; a falloff that grows with distance evens that
        // out, so the road is lit along its length and ends at the cut-off.
        decay={-0.6}
        distance={reach + (full ? 8 : 4)}
        intensity={full ? 13 : 9}
      />
      <object3D ref={target} position={aim} />
    </>
  );
}

/**
 * Your headlamps on `beam`, from the car's nose at (`x`, `z`), lighting
 * the road to about `reach` metres and no further.
 */
export function Headlamps({
  x,
  z,
  beam,
  reach,
}: {
  x: number;
  z: number;
  beam: Beam;
  reach: number;
}) {
  const full = beam === "full";
  return (
    <group>
      {[-0.62, 0.62].map((side) => (
        <React.Fragment key={side}>
          <Lamp
            at={[x - 0.15, 0.68, z + side]}
            // Dipped aims down and a little to the left (the verge, away
            // from oncoming eyes); full looks level, straight down the road.
            aim={[
              x + (full ? reach : reach * 0.75),
              full ? 0.5 : 0,
              z + side * 0.4 - (full ? 0 : 0.6),
            ]}
            full={full}
            reach={reach}
          />
          <Glow position={[x + 0.05, 0.68, z + side]} size={0.7} />
        </React.Fragment>
      ))}
    </group>
  );
}

/** A duka's bare bulb at night, warm on its front and the murram before it. */
export function Bulb({
  position,
  reach = 12,
}: {
  position: [number, number, number];
  reach?: number;
}) {
  return (
    <group position={position}>
      <pointLight args={["#ffc27a", 6, reach, 1]} />
      <Glow position={[0, 0, 0]} size={0.8} colour="#ffd59a" />
    </group>
  );
}
