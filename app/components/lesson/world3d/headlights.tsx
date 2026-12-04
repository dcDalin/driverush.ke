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

export type Beam = "dipped" | "full";

let glowTexture: THREE.Texture | null = null;
/** A soft round glow, drawn once. */
function glow() {
  if (glowTexture) return glowTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,250,230,1)");
  g.addColorStop(0.25, "rgba(255,240,200,0.55)");
  g.addColorStop(1, "rgba(255,230,180,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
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
  const material = React.useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: glow(),
        color: colour,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        toneMapped: false,
      }),
    [colour],
  );
  return <sprite position={position} scale={size} material={material} />;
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
  const lamps = React.useMemo(
    () =>
      [-0.62, 0.62].map((side) => {
        const light = new THREE.SpotLight("#fff3d8");
        const target = new THREE.Object3D();
        light.target = target;
        return { side, light, target };
      }),
    [],
  );
  const invalidate = useThree((s) => s.invalidate);
  React.useLayoutEffect(() => {
    const full = beam === "full";
    for (const { side, light, target } of lamps) {
      light.position.set(x - 0.15, 0.68, z + side);
      // Dipped aims down and a little to the left (the verge, away from
      // oncoming eyes); full looks level, straight down the road.
      target.position.set(
        x + (full ? reach : reach * 0.75),
        full ? 0.5 : 0,
        z + side * 0.4 - (full ? 0 : 0.6),
      );
      light.angle = full ? 0.2 : 0.42;
      light.penumbra = full ? 0.55 : 0.7;
      // A lamp low over the road meets it at a grazing angle that thins
      // with distance; a falloff that grows with distance evens that out,
      // so the road is lit along its length and ends at the cut-off.
      light.decay = -0.6;
      light.distance = reach + (full ? 8 : 4);
      light.intensity = full ? 13 : 9;
      target.updateMatrixWorld();
    }
    invalidate();
  }, [lamps, x, z, beam, reach, invalidate]);
  return (
    <group>
      {lamps.map(({ side, light, target }) => (
        <React.Fragment key={side}>
          <primitive object={light} />
          <primitive object={target} />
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
