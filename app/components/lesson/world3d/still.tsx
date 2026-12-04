/**
 * An empty marker where something fixed stands (a pole, a trunk), for the
 * development check that nothing is driven into it (`overlap-watch.ts`).
 * Draws nothing; in a build it is not there at all.
 */
import { stillData, WATCHING } from "./overlap-watch";

export function Still({
  name,
  x,
  z,
  r,
  hl,
  hw,
  yaw = 0,
}: {
  name: string;
  /** Where it stands (m, in the parent's frame). */
  x: number;
  z: number;
  /** A post's half width (m). */
  r?: number;
  /** Or a footprint's half sizes along its own x and z (m). */
  hl?: number;
  hw?: number;
  yaw?: number;
}) {
  if (!WATCHING) return null;
  return (
    <object3D
      position={[x, 0, z]}
      rotation={[0, yaw, 0]}
      userData={stillData(
        name,
        r !== undefined ? { r } : { hl: hl ?? 0.2, hw: hw ?? 0.2 },
      )}
    />
  );
}
