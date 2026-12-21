/**
 * The Model Town Board's table as every screen of it shows it: the room's
 * light and the sun, the table and its frame, the board's paint, a school's
 * logo engraved on the brass plates, the classroom round it, and on the high
 * tier the room reflected in the cars' paint. What sits on the board (cars,
 * pieces, drawings) is the caller's, inside it.
 *
 * The sun's shadow picture covers only the part of the board in view:
 * `sunAt` says where that is (its middle and its span), read every frame.
 */
import { useFrame } from "@react-three/fiber";
import * as React from "react";
import type * as THREE from "three";

import type { BoardTier } from "../quality";
import type { Sponsor } from "../school";
import { CarReflection } from "./board-car";
import { BoardPaint, boardPaintShapes } from "./board-paint";
import { Quietly } from "./quietly";
import { Reflections } from "./reflections";
import { Room } from "./room";
import { CX, CZ, ROOM_COLOUR, SUN_OFFSET } from "./shared";
import { SchoolBrass, TableTop } from "./table-top";

export type SunAt = { x: number; z: number; span: number };

export function BoardStage({
  tier,
  school,
  sunAt,
  children,
}: {
  tier: BoardTier;
  /** The school whose logo, classroom and paint the table wears, or none. */
  school: Sponsor | null;
  /** The part of the board the shadows are wanted on. */
  sunAt?: React.RefObject<SunAt | null>;
  children?: React.ReactNode;
}) {
  const high = tier === "high";
  const paint = React.useMemo(() => boardPaintShapes(), []);
  const sun = React.useRef<THREE.DirectionalLight>(null);
  const [engraved, setEngraved] = React.useState<THREE.Texture | null>(null);
  const [room, setRoom] = React.useState<THREE.Texture | null>(null);

  useFrame(() => {
    const light = sun.current;
    if (!light) return;
    const at = sunAt?.current ?? { x: CX, z: CZ, span: 240 };
    light.position.set(at.x + SUN_OFFSET.x, SUN_OFFSET.y, at.z + SUN_OFFSET.z);
    light.target.position.set(at.x, 0, at.z);
    light.target.updateMatrixWorld();
    if (!high) return;
    const reach = Math.min(200, Math.max(24, at.span * 0.75));
    const shadow = light.shadow.camera;
    if (shadow.right !== reach) {
      shadow.left = -reach;
      shadow.right = reach;
      shadow.top = reach;
      shadow.bottom = -reach;
      shadow.updateProjectionMatrix();
    }
  }, -1);

  return (
    <CarReflection value={room}>
      <color attach="background" args={[ROOM_COLOUR]} />
      <hemisphereLight args={["#dfeaff", "#6a7a4a", high ? 0.6 : 1.25]} />
      {/* Sun through a window: one warm light from over the left shoulder. */}
      <directionalLight
        ref={sun}
        intensity={high ? 3.1 : 2.3}
        color="#fff0d6"
        castShadow={high}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={30}
        shadow-camera-far={760}
        shadow-bias={-0.0004}
      />
      <Reflections high={high} take={school?.id ?? "none"} onRoom={setRoom} />
      <TableTop
        tier={tier}
        plain={paint ? null : { map: null }}
        engraved={engraved}
      />
      {paint && (
        <BoardPaint paint={paint} shadows={high} anisotropy={high ? 16 : 4} />
      )}
      {school?.logo.mono ? (
        <Quietly key={school.id}>
          <React.Suspense fallback={null}>
            <SchoolBrass logoUrl={school.logo.mono} onEngraved={setEngraved} />
          </React.Suspense>
        </Quietly>
      ) : null}
      <Room school={school} adBanner={null} small={!high} />
      {children}
    </CarReflection>
  );
}
