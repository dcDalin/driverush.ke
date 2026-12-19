/**
 * The cabin car in a livery (chapter 5): the school's saloon wrap on its
 * paint and the school's name board on its roof, as the board's own car
 * wears them (`board-car.tsx`). The cabin file lays its paint out on the
 * board saloon's wrap template (`wrapUvs` in scripts/build-cockpit.mjs), so
 * every school's saloon livery fits it as it is, and says where the roof
 * board stands (`roof` on the file's root). An exclusive livery (a paid
 * promotion) wears its own wrap and board instead.
 *
 * Without a livery the car keeps its own paint, given a clear coat over it
 * as a real car's has.
 */
import { TopBoard } from "@workspace/board-3d/table/top-board";
import { useSturdyTexture } from "@workspace/board-3d/use-sturdy-texture";
import * as React from "react";
import * as THREE from "three";

import type { BoardTier } from "~/lib/board/quality";
import type { CabinLook } from "~/lib/lesson/cabin/livery";

/**
 * Puts the look on the car (`scene`, the cabin file's): suspends until the
 * wrap and the board's picture are in, so the car is never seen plain and
 * then painted.
 */
export function CabinLivery({
  scene,
  look,
  tier,
}: {
  scene: THREE.Object3D;
  look: CabinLook | null;
  tier: BoardTier;
}) {
  const anisotropy = tier === "high" ? 8 : 2;
  const [wrap = null] = useSturdyTexture(look?.wrap ? [look.wrap] : [], {
    anisotropy,
  });
  const [art = null] = useSturdyTexture(look?.board ? [look.board.src] : [], {
    anisotropy,
  });
  // Laid out as glTF expects (not flipped), as the board's cars want it.
  if (wrap && wrap.flipY) {
    wrap.flipY = false;
    wrap.needsUpdate = true;
  }

  // The paint's meshes; each wears its own copy of the paint while this
  // is shown (put on in an effect, the source's put back after).
  const meshes = React.useMemo(() => {
    const out: THREE.Mesh[] = [];
    scene.getObjectByName("paint")?.traverse((o) => {
      if (o instanceof THREE.Mesh) out.push(o);
    });
    return out;
  }, [scene]);
  React.useLayoutEffect(() => {
    const undo: (() => void)[] = [];
    for (const mesh of meshes) {
      const before = mesh.material;
      if (!(before instanceof THREE.MeshStandardMaterial)) continue;
      const m = before.clone();
      m.map = wrap;
      if (wrap) m.color.set("#ffffff");
      else if (look) m.color.set(look.base);
      // Paint under a clear coat: the colour a little soft, the coat
      // glossy over it.
      m.roughness = 0.38;
      m.metalness = 0.05;
      if (m instanceof THREE.MeshPhysicalMaterial) {
        m.clearcoat = 1;
        m.clearcoatRoughness = 0.04;
      }
      mesh.material = m;
      undo.push(() => {
        mesh.material = before;
        m.dispose();
      });
    }
    return () => {
      for (const f of undo) f();
    };
  }, [meshes, wrap, look]);

  const roof = scene.children[0]?.userData.roof as
    { y: number; z: number } | undefined;
  if (!look?.board || !art || !roof) return null;
  return (
    <TopBoard spec={look.board} art={art} simple={tier === "low"} at={roof} />
  );
}
